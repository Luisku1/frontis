import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { ensure, Problem, text, uuid } from '../domain/rules.ts';
import type { Gateway, VerifiedPayment } from '../infrastructure/preferences.ts';
import { type Actor, audit, member, owner, transaction, type Tx } from './common.ts';
import { allocate, interval, lockCourt, pilot, releaseExpired, verifyDelivery } from './capacity.ts';
import { requestFields, tokenHash } from './requests.ts';
import { renew } from './series.ts';

type Gateways = ReadonlyMap<string,Gateway>;
const system = () => new Date();
const service = (org:string) => ({org,user:'mercado_pago',venue:null,owner:false});

function receiver(gateways:Gateways,org:string) {
  const gateway = gateways.get(org);
  ensure(gateway,'Pago en línea desactivado.',503);
  ensure([...gateways.values()].filter(g=>g.seller===gateway.seller).length===1,'Receptor ambiguo.',409);
  return gateway;
}

// Nunca repetir el POST de Preferences si la respuesta se perdió. El intento y la
// retención ya están confirmados en PostgreSQL al iniciar el transporte.
export async function checkout(pool:Pool,gateways:Gateways,token:string,key:string,clock=system) {
  ensure(gateways.size,'Pago en línea desactivado.',503);
  const attempt = await transaction(pool,async db => {
    const {rows:[ref]} = await db.query('SELECT id,org_id,court_id FROM requests WHERE token_hash=$1',[tokenHash(text(token))]);
    ensure(ref,'Folio no encontrado.',404);
    const actor = service(ref.org_id);
    const gateway = receiver(gateways,actor.org);
    await renew(db,actor.org,null,clock());
    const court = await lockCourt(db,actor,ref.court_id);
    const {rows:[r]} = await db.query(`SELECT ${requestFields},r.policy,r.starts FROM requests r
      JOIN courts c ON r.court_id=c.id JOIN venues v ON v.id=c.venue_id WHERE r.id=$1 FOR UPDATE OF r`,[ref.id]);
    const from = clock();
    const {rows:[prior]} = await db.query(`SELECT a.*,b.status,b.expires FROM attempts a
      JOIN bookings b ON b.id=a.booking_id WHERE a.org_id=$1 AND a.key=$2`,[actor.org,uuid(key)]);
    if (prior) {
      ensure(prior.request_id===ref.id && prior.seller===gateway.seller,'Clave utilizada.',409);
      ensure(prior.status==='hold' && prior.expires>from,'Intento finalizado. Consulta el seguimiento.',409);
      ensure(prior.url,'Resultado incierto. Requiere conciliación.',409);
      return {prior:{reference:String(prior.id),url:String(prior.url)}};
    }
    ensure(r.status==='deposit' && r.deposit>0 && r.starts>from,'Sin anticipo solicitado vigente.',409);
    ensure(!(await db.query(`SELECT 1 FROM receipts p JOIN attempts a ON a.id=p.attempt_id
      WHERE a.request_id=$1 AND p.refund_id IS NULL`,[r.id])).rowCount,'Pago en resolución.',409);
    await interval(db,court,r,from);
    const until = new Date(Math.min(from.getTime()+pilot.holdMinutes*60000,r.starts.getTime()));
    const b = await allocate(db,actor,r.policy,{...r,channel:'web'},from,'hold',until);
    const reference = randomUUID();
    await db.query(`INSERT INTO attempts(id,org_id,request_id,booking_id,key,seller,cents)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,[reference,actor.org,r.id,b.id,key,gateway.seller,r.deposit]);
    return {gateway,input:{reference,cents:Number(r.deposit),from,until}};
  });
  if (attempt.prior) return attempt.prior;
  const {gateway,input} = attempt;
  const preference = await gateway.create(input);
  const saved = await pool.query(`UPDATE attempts a SET preference=$2,url=$3 FROM bookings b WHERE a.id=$1
    AND b.id=a.booking_id AND b.status='hold' AND b.expires>$4`,[input.reference,preference.id,preference.url,clock()]);
  ensure(saved.rowCount,'Retención finalizada. Consulta el seguimiento.',409);
  return {reference:input.reference,url:preference.url};
}

function validate(p:VerifiedPayment,id:string,seller:string,reference:string,cents:number) {
  ensure(p.live===false && p.id===id && p.currency==='MXN' && p.cents===cents &&
    p.reference===reference && p.seller===seller,'El pago no corresponde al intento.',409);
}

async function apply(pool:Pool,org:string,gateway:Gateway,id:string,clock:()=>Date,expected?:string) {
  const p = await gateway.payment(id);
  ensure(!expected || p.reference===expected,'Referencia distinta.',409);
  const actor = service(org);
  return transaction(pool,async db => {
    const {rows:[a]} = await db.query(`SELECT a.*,b.court_id FROM attempts a JOIN bookings b ON b.id=a.booking_id
      WHERE a.org_id=$1 AND a.id=$2 AND a.seller=$3`,[org,uuid(p.reference),gateway.seller]);
    ensure(a,'Intento desconocido.',404);
    validate(p,id,a.seller,a.id,a.cents);
    const court = await lockCourt(db,actor,a.court_id);
    const {rows:[prior]} = await db.query('SELECT * FROM receipts WHERE seller=$1 AND payment_id=$2',[a.seller,id]);
    if (prior) {
      ensure(prior.attempt_id===a.id,'El pago pertenece a otro intento.',409);
      return prior.reason as string;
    }
    if (p.status!=='approved' || p.detail!=='accredited' || p.refunded!==0) return 'unapplied';
    const now = clock();
    await releaseExpired(db,court,now);
    const {rows:[b]} = await db.query(`SELECT b.*,r.status AS state,r.deposit,r.starts AS requested_start
      FROM bookings b JOIN requests r ON r.id=$2 WHERE b.id=$1 FOR UPDATE OF b,r`,[a.booking_id,a.request_id]);
    let reason = 'applied';
    if (b.status!=='hold' || b.expires<=now) reason = 'Fuera de retención';
    else if (b.state!=='deposit' || b.deposit!==p.cents || b.requested_start<=now) reason = 'Solicitud modificada';
    else if ((await db.query(`SELECT 1 FROM payments WHERE org_id=$1 AND method='terminal' AND reference=$2`,[org,id])).rowCount) {
      reason = 'Posible cobro manual duplicado';
    } else {
      try {
        await verifyDelivery(db,court,b.starts,now);
      } catch (e) {
        if (!(e instanceof Problem && e.code==='DELIVERY')) throw e;
        reason = 'Falta verificar entrega';
      }
    }
    await db.query('INSERT INTO receipts(seller,payment_id,attempt_id,reason) VALUES ($1,$2,$3,$4)',[a.seller,id,a.id,reason]);
    if (reason==='applied') {
      await db.query("UPDATE bookings SET status='confirmed',version=version+1 WHERE id=$1",[b.id]);
      await db.query("UPDATE requests SET status='approved',booking_id=$2,version=version+1 WHERE id=$1",[a.request_id,b.id]);
      await db.query('INSERT INTO visit_accounts(org_id,booking_id,responsible,rent) VALUES ($1,$2,$3,$4)',[org,b.id,b.name,b.price]);
      await db.query(`INSERT INTO payments(org_id,booking_id,actor,kind,amount,method,reference)
        VALUES ($1,$2,$3,'online',$4,'mercado_pago',$5)`,[org,b.id,actor.user,a.cents,id]);
    } else if (b.status==='hold') {
      await db.query("UPDATE bookings SET status='expired',version=version+1 WHERE id=$1",[b.id]);
    }
    await audit(db,actor,a.id,'paymentVerified',reason);
    return reason;
  });
}

export async function notify(pool:Pool,gateways:Gateways,org:string,id:string,request:string,signature:string,clock=system) {
  const gateway = receiver(gateways,org);
  ensure(gateway.verify(id,request,signature,clock()),'Firma inválida.',401);
  return apply(pool,org,gateway,id,clock);
}

export async function reconcile(pool:Pool,gateways:Gateways,user:string,org:string,reference:string,clock=system) {
  const gateway = receiver(gateways,org);
  await transaction(pool,async db => {
    owner(await member(db,user,org));
    ensure((await db.query('SELECT 1 FROM attempts WHERE id=$1 AND org_id=$2 AND seller=$3',
      [uuid(reference),org,gateway.seller])).rowCount,'Intento desconocido.',404);
  });
  const outcomes = [];
  for (const id of await gateway.find(reference)) outcomes.push(await apply(pool,org,gateway,id,clock,reference));
  return outcomes;
}

export async function reviews(db:Tx,actor:Actor) {
  if (!actor.owner) return [];
  return (await db.query(`SELECT a.id AS reference,a.cents,r.reason,r.payment_id AS "paymentId"
    FROM receipts r JOIN attempts a ON a.id=r.attempt_id WHERE a.org_id=$1 AND r.reason<>'applied'
    AND r.refund_id IS NULL ORDER BY r.received_at`,[actor.org])).rows;
}

export async function refundOnline(pool:Pool,gateways:Gateways,user:string,org:string,id:string,reason:string) {
  const gateway = receiver(gateways,org);
  const item = await transaction(pool,async db => {
    const actor = await member(db,user,org);
    owner(actor);
    text(reason,200);
    const {rows:[r]} = await db.query(`SELECT r.*,a.cents,b.id AS booking,b.status,b.court_id FROM receipts r
      JOIN attempts a ON a.id=r.attempt_id JOIN bookings b ON b.id=a.booking_id
      WHERE r.seller=$1 AND r.payment_id=$2 AND a.org_id=$3 FOR UPDATE OF r`,[gateway.seller,id,org]);
    ensure(r && (r.reason!=='applied' || r.status==='cancelled'),'Cancela la reserva para devolver el pago.',409);
    if (!r.refund_key) {
      r.refund_key = randomUUID();
      await db.query('UPDATE receipts SET refund_key=$3 WHERE seller=$1 AND payment_id=$2',[gateway.seller,id,r.refund_key]);
      await audit(db,actor,r.attempt_id,'requestRefund',reason);
    }
    return r;
  });
  if (item.refund_id) return item.refund_id;
  const result = await gateway.refund(id,item.refund_key);
  const verified = await gateway.payment(id);
  validate(verified,id,gateway.seller,item.attempt_id,item.cents);
  ensure(result.status==='approved' && verified.status==='refunded' && verified.refunded===item.cents,
    'Devolución por comprobar.',409);
  return transaction(pool,async db => {
    const actor = service(org);
    await lockCourt(db,actor,item.court_id);
    const changed = await db.query('UPDATE receipts SET refund_id=$2 WHERE refund_key=$1 AND refund_id IS NULL',
      [item.refund_key,result.id]);
    if (changed.rowCount && item.reason==='applied') {
      await db.query(`INSERT INTO payments(org_id,booking_id,actor,kind,amount,method,reference,reason)
        VALUES ($1,$2,$3,'refund',$4,'mp_refund',$5,$6)`,[org,item.booking,actor.user,-item.cents,result.id,id]);
      await db.query('UPDATE bookings SET version=version+1 WHERE id=$1',[item.booking]);
    }
    if (changed.rowCount) await audit(db,actor,item.attempt_id,'refundVerified',result.id);
    return result.id;
  });
}
