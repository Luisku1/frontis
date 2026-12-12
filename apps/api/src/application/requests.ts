import { createHash, createHmac } from 'node:crypto';
import type { Pool } from 'pg';
import { day, ensure, type Input, integer, person, rent, text, uuid } from '../domain/rules.ts';
import { allocate, type Court, interval, lockCourt, lockedBooking, pilot, releaseExpired, verifyDelivery } from './capacity.ts';
import { type Actor, audit, current, once, owner, transaction, type Tx } from './common.ts';
import { upfront } from './accounts.ts';
import { renew } from './series.ts';

export function tokenHash(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

async function business(db: Tx, slug: string) {
  const {rows:[org]} = await db.query('SELECT id,name FROM organizations WHERE slug=$1',[text(slug)]);
  ensure(org, 'Negocio no encontrado.',404);
  return org as {id:string;name:string};
}

export function published(pool: Pool, slug: string, date: string, now = new Date()) {
  return transaction(pool,async db => {
    day(date);
    const org = await business(db,slug);
    await renew(db,org.id,null,now);
    const venues = (await db.query(`SELECT id,name,zone FROM venues WHERE org_id=$1 AND
      $2::date - ($3::timestamptz AT TIME ZONE zone)::date BETWEEN 0 AND $4 ORDER BY name,id`,
      [org.id,date,now,pilot.horizon-1])).rows;
    const courts = (await db.query(`SELECT id,venue_id AS "venueId",name,open,close,step,rate,deposit,version FROM courts
      WHERE org_id=$1 AND venue_id=ANY($2::uuid[]) ORDER BY name,id`,[org.id,venues.map(v=>v.id)])).rows;
    const busy = (await db.query(`SELECT b.court_id AS "courtId",b.status='block' AS disabled,to_char(b.starts AT TIME ZONE v.zone,'HH24:MI') AS start,
      to_char(b.ends AT TIME ZONE v.zone,'HH24:MI') AS end FROM bookings b
      JOIN courts c ON c.id=b.court_id JOIN venues v ON c.venue_id=v.id
      WHERE b.org_id=$1 AND b.court_id=ANY($2::uuid[]) AND (b.starts AT TIME ZONE v.zone)::date=$3
        AND b.status NOT IN ('cancelled','expired') AND (b.status<>'hold' OR b.expires>$4)
        ORDER BY b.starts`,[org.id,courts.map(c=>c.id),date,now])).rows;
    return { name:org.name,venues,courts,busy,horizon:pilot.horizon };
  });
}

export function requestSlot(pool: Pool, secret: string, slug: string, key: string, input: Input, fixedTime?:Date) {
  return transaction(pool,async db => {
    const org = await business(db,slug);
    const token = createHmac('sha256',secret).update(`guest/${org.id}/${uuid(key)}`).digest('base64url');
    const actor = {org:org.id,user:'guest',venue:null,owner:false};
    const result = await once(db,'guest',org.id,key,input,async () => {
      await renew(db,org.id,null,fixedTime ?? new Date());
      const court = await lockCourt(db,actor,uuid(input.courtId));
      const now = fixedTime ?? new Date();
      current(input.version,court.version);
      const slot = await interval(db,court,input,now);
      ensure(slot.starts > now,'Ese horario ya empezó.',409);
      const {name,contact} = person(input,true);
      await releaseExpired(db,court,now);
      const occupied = (await db.query(`SELECT status FROM bookings WHERE court_id=$1
        AND status NOT IN ('cancelled','expired') AND tstzrange(starts,ends,'[)') && tstzrange($2,$3,'[)')`,
        [court.id,slot.starts,slot.ends])).rows;
      ensure(!occupied.some(row=>row.status==='block'),'Horario inhabilitado.',409);
      ensure(input.action === (occupied.length ? 'wait':'request'), 'La disponibilidad cambió. Actualiza para continuar.',409);
      const {rows:[row]} = await db.query(`INSERT INTO requests(org_id,court_id,token_hash,status,starts,ends,name,contact,policy,deposit)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [org.id,court.id,tokenHash(token),occupied.length?'waiting':'pending',slot.starts,slot.ends,name,contact,court,
          Math.min(court.deposit,rent(court.rate,slot.minutes))]);
      return {id:row.id};
    });
    return {id:result.id,token};
  });
}

export async function track(pool: Pool,token: string, now = new Date()) {
  const {rows:[row]} = await pool.query(`SELECT CASE
    WHEN b.status='cancelled' THEN 'cancelled'
    WHEN r.status IN ('pending','waiting','deposit') AND r.starts <= $2 THEN 'expired' ELSE r.status END AS status,
    to_char(coalesce(b.starts,r.starts) AT TIME ZONE v.zone,'YYYY-MM-DD') AS date,
    to_char(coalesce(b.starts,r.starts) AT TIME ZONE v.zone,'HH24:MI') AS start,
    extract(epoch FROM coalesce(b.ends-b.starts,r.ends-r.starts))::int/60 AS minutes,
    c.name AS court,r.deposit FROM requests r JOIN courts c ON c.id=r.court_id JOIN venues v ON v.id=c.venue_id
    LEFT JOIN bookings b ON b.id=r.booking_id WHERE r.token_hash=$1`,[tokenHash(text(token)),now]);
  ensure(row,'Folio no encontrado.',404);
  return row;
}

export const requestFields = `r.id,r.court_id AS "courtId",r.version,r.status,r.deposit,r.created_at AS "createdAt",
  to_char(r.starts AT TIME ZONE v.zone,'YYYY-MM-DD') AS date,
  to_char(r.starts AT TIME ZONE v.zone,'HH24:MI') AS start,
  extract(epoch FROM r.ends-r.starts)::int/60 AS minutes,r.name,r.contact`;

export async function inbox(db: Tx,actor: Actor,now: Date) {
  // La bandeja incluye fechas distintas del día consultado en la agenda.
  return (await db.query(`SELECT ${requestFields}, EXISTS (
      SELECT FROM bookings b WHERE b.org_id=r.org_id AND b.court_id=r.court_id
        AND b.status NOT IN ('cancelled','expired') AND (b.status<>'hold' OR b.expires>$3)
        AND tstzrange(b.starts,b.ends,'[)') && tstzrange(r.starts,r.ends,'[)')
    ) AS occupied
    FROM requests r JOIN courts c ON r.court_id=c.id JOIN venues v ON v.id=c.venue_id
    WHERE r.org_id=$1 AND ($2::uuid IS NULL OR c.venue_id=$2) AND r.starts>$3
      AND r.status IN ('pending','waiting','deposit') ORDER BY r.created_at,r.id`,[actor.org,actor.venue,now])).rows;
}

export async function decide(db: Tx,actor: Actor,input: Input,clock: ()=>Date) {
  const id = uuid(input.id);
  const {rows:[ref]} = await db.query('SELECT court_id FROM requests WHERE org_id=$1 AND id=$2',[actor.org,id]);
  ensure(ref,'Solicitud fuera de tu alcance.',403);
  const court = await lockCourt(db,actor,ref.court_id);
  const {rows:[r]} = await db.query(`SELECT ${requestFields},r.policy,r.starts FROM requests r
    JOIN courts c ON r.court_id=c.id JOIN venues v ON v.id=c.venue_id WHERE r.id=$1 FOR UPDATE OF r`,[id]);
  current(input.version,r.version);
  const now = clock();
  await releaseExpired(db,court,now);
  ensure(!(await db.query(`SELECT 1 FROM attempts a JOIN bookings b ON b.id=a.booking_id
    WHERE a.request_id=$1 AND b.status='hold'`,[id])).rowCount,'Hay un checkout vigente.',409);
  ensure(['pending','waiting','deposit'].includes(r.status) && r.starts>now,'Solicitud resuelta o vencida.',409);
  let deposit = r.deposit;
  let bookingId = null;
  let status = 'rejected';
  if (input.action === 'approve') {
    const policy: Court = r.policy;
    const selection = {...r,channel:'web'};
    await interval(db,court,selection,now);
    const booking = await allocate(db,actor,policy,selection,now);
    await upfront(db,actor,booking,input,deposit);
    bookingId = booking.id;
    status = 'approved';
  } else if (input.action === 'requestDeposit') {
    ensure(r.status !== 'waiting','La lista de espera no genera cobros.');
    deposit = integer(input.amount,1,rent(r.policy.rate,r.minutes));
    if (deposit < r.deposit) {
      owner(actor);
      text(input.reason,200);
    }
    status = 'deposit';
  }
  await audit(db,actor,id,text(input.action),text(input.reason,200,true));
  await db.query('UPDATE requests SET status=$2,deposit=$3,booking_id=$4,version=version+1 WHERE id=$1',
    [id,status,deposit,bookingId]);
  return {id};
}

export async function visit(db: Tx,actor: Actor,input: Input,clock: ()=>Date) {
  const {court,booking:b} = await lockedBooking(db,actor,input);
  const now = clock();
  if (input.action === 'start') {
    ensure(b.status==='confirmed' && b.starts<=now && now<b.ends,'Solo puedes iniciar durante el horario confirmado.',409);
    await verifyDelivery(db,court,now,now);
    await db.query("UPDATE bookings SET status='active',actual_start=$2,version=version+1 WHERE id=$1",[b.id,now]);
  } else {
    ensure(b.status==='active','No hay visita abierta.',409);
    await db.query("UPDATE bookings SET status='closed',actual_end=$2,version=version+1 WHERE id=$1",[b.id,now]);
  }
  await audit(db,actor,b.id,text(input.action),input.action==='close'?'Entrega verificada':'');
  return {id:b.id};
}
