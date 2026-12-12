import { extraCharge } from '../domain/money.ts';
import { ensure, type Input, integer, text, uuid } from '../domain/rules.ts';
import { type Actor, audit, owner, type Tx } from './common.ts';
import type { Booking, Court } from './capacity.ts';

export async function account(db: Tx,b: Booking) {
  await db.query('INSERT INTO visit_accounts (org_id,booking_id,responsible,rent) VALUES ($1,$2,$3,$4)',
    [b.orgId,b.id,b.name,b.price]);
}

export async function receipt(db: Tx,actor: Actor,id: string,input: Input,kind: string,amount: number) {
  const method = text(input.method);
  ensure(['cash','terminal','transfer'].includes(method), 'Forma de pago inválida.');
  const reference = text(input.reference,120,method==='cash');
  ensure(['deposit','payment'].includes(kind),'Tipo de cobro inválido.');
  await db.query(`INSERT INTO payments(org_id,booking_id,actor,kind,amount,method,reference)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`,[actor.org,id,actor.user,kind,amount,method,reference]);
}

export async function upfront(db: Tx,actor: Actor,b: Booking,input: Input,due: number) {
  if (input.advance) {
    await receipt(db,actor,b.id,input,'deposit',integer(input.advance,Math.max(1,due),b.price));
  } else if (due) {
    owner(actor);
    text(input.reason,200);
  }
}

export async function balance(db: Tx,id: string) {
  const {rows:[row]} = await db.query('SELECT * FROM balances WHERE booking_id=$1',[id]);
  ensure(row,'Cuenta no disponible.',409);
  return row;
}

export async function settle(db: Tx,actor: Actor,b: Booking,input: Input) {
  const a = await balance(db,b.id);
  const reason = text(input.reason,200,input.action==='payment');
  if (input.action === 'payment') {
    ensure(['active','confirmed','closed'].includes(b.status),'No admite pagos.',409);
    await receipt(db,actor,b.id,input,text(input.kind),integer(input.amount,1,a.total-a.paid));
  } else {
    owner(actor);
    if (input.action === 'reverse') {
      const {rows:[original]} = await db.query(`SELECT amount FROM payments WHERE booking_id=$1
        AND id=$2 AND kind IN ('deposit','payment')`,[b.id,uuid(input.paymentId)]);
      ensure(original && a.paid >= original.amount,'El cobro no se puede corregir.',409);
      await db.query(`INSERT INTO payments(org_id,booking_id,actor,kind,amount,method,reference,reason,reverses)
        VALUES ($1,$2,$3,'reversal',$4,'correction','',$5,$6)`,
        [actor.org,b.id,actor.user,-original.amount,reason,input.paymentId]);
    } else {
      ensure(b.status==='cancelled' && a.paid>0,'Sin devolución pendiente.',409);
      ensure(!a.payments.some((p:{kind:string})=>p.kind==='online') ||
        a.payments.some((p:{method:string})=>p.method==='mp_refund'),'Requiere conciliación con el proveedor.',409);
      await db.query(`INSERT INTO payments(org_id,booking_id,actor,kind,amount,method,reference,reason)
        VALUES ($1,$2,$3,'refund',$4,'manual',$5,$6)`,
        [actor.org,b.id,actor.user,-a.paid,text(input.reference,120),reason]);
    }
  }
  await db.query('UPDATE bookings SET version=version+1 WHERE id=$1',[b.id]);
  await audit(db,actor,b.id,text(input.action),reason);
  return {id:b.id};
}

export async function extend(db: Tx,actor: Actor,court: Court,b: Booking,input: Input,now: Date) {
  ensure(['confirmed','active'].includes(b.status) && now<b.ends,'No se autoriza una extensión retroactiva.',409);
  const add = integer(input.minutes,1,1440);
  const ends = new Date(b.ends.getTime()+add*60000);
  const {rows:[check]} = await db.query(`SELECT ($1::timestamptz AT TIME ZONE $3)::date=($2::timestamptz AT TIME ZONE $3)::date
    AND ($1::timestamptz AT TIME ZONE $3)::time <= $4::time AS fits`,[ends,b.starts,court.zone,court.close]);
  ensure(check.fits,'La extensión supera el horario de la cancha.');
  const totalMinutes = (ends.getTime()-b.originalEnd.getTime())/60000;
  const extra = extraCharge(b.policy.rate,totalMinutes,b.policy.tolerance,b.policy.unit);
  await db.query('UPDATE bookings SET ends=$2,version=version+1 WHERE id=$1',[b.id,ends]);
  const result = await db.query('UPDATE visit_accounts SET extra=$2 WHERE booking_id=$1',[b.id,extra]);
  ensure(result.rowCount,'Falta la cuenta.',409);
  await audit(db,actor,b.id,'extend',`+${add} min`,b);
  return {id:b.id};
}

export async function pendingRefunds(db: Tx,actor: Actor) {
  return (await db.query(`SELECT b.id,b.name,b.court_id AS "courtId",a.paid AS amount,b.version
    FROM bookings b JOIN balances a ON a.booking_id=b.id JOIN courts c ON c.id=b.court_id
    WHERE b.org_id=$1 AND ($2::uuid IS NULL OR c.venue_id=$2) AND b.status='cancelled' AND a.paid>0`,
    [actor.org,actor.venue])).rows;
}
