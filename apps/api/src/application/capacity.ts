import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { clock, courtTerms, day, ensure, integer, type Input, minute, person, rent, text, uuid } from '../domain/rules.ts';
import { bookings, courts } from '../infrastructure/schema.ts';
import { type Actor, audit, current, owner, type Tx } from './common.ts';
import { account, balance, upfront } from './accounts.ts';

export type Court = typeof courts.$inferSelect & { zone: string; horizon: number };
export type Booking = typeof bookings.$inferSelect;
export const pilot = { horizon: 60, holdMinutes: 15 };

export async function verifyDelivery(db: Tx,court: Court,starts: Date,now: Date) {
  if (starts.getTime() > now.getTime()+court.step*60000) return;
  const old = await db.query("SELECT 1 FROM bookings WHERE court_id=$1 AND status='active' AND ends<=$2",[court.id,now]);
  ensure(!old.rowCount, 'Falta verificar la entrega de la visita anterior.',409,'DELIVERY');
}

export async function lockCourt(db: Tx, actor: Actor, courtId: string): Promise<Court> {
  const [court] = await drizzle(db).select().from(courts)
    .where(and(eq(courts.id, courtId), eq(courts.orgId, actor.org))).for('update');
  ensure(court && (!actor.venue || court.venueId === actor.venue), 'Cancha fuera de tu alcance.', 403);
  const { rows: [venue] } = await db.query('SELECT zone FROM venues WHERE id=$1 AND org_id=$2',[court.venueId,actor.org]);
  return { ...court, zone: venue.zone, horizon: pilot.horizon };
}

export async function lockedBooking(db: Tx, actor: Actor, input: Input) {
  const id = uuid(input.id);
  const { rows: [row] } = await db.query('SELECT court_id FROM bookings WHERE org_id=$1 AND id=$2',[actor.org,id]);
  ensure(row, 'Reserva fuera de tu alcance.', 403);
  const court = await lockCourt(db, actor, row.court_id);
  const [booking] = await drizzle(db).select().from(bookings).where(and(eq(bookings.id,id),eq(bookings.orgId,actor.org))).for('update');
  ensure(booking, 'Reserva inexistente.', 404);
  current(input.version, booking.version);
  return { court, booking };
}

export async function interval(db: Tx, court: Court, input: Input, now: Date) {
  const date = day(input.date);
  const start = clock(input.start);
  const minutes = integer(input.minutes, court.step, 1440);
  ensure(start >= court.open && minute(start) + minutes <= minute(court.close) &&
    minute(start) % court.step === 0 && minutes % court.step === 0, 'Fuera de horario o duración incompatible.');
  const { rows: [r] } = await db.query(`
    WITH local AS (SELECT $1::timestamp AS wall, $2::text AS zone),
    slot AS (SELECT *, wall AT TIME ZONE zone AS starts FROM local)
    SELECT starts, starts + make_interval(mins=>$3) AS ends,
      (starts AT TIME ZONE zone)=wall AND
      ((starts + make_interval(mins=>$3)) AT TIME ZONE zone)=wall+make_interval(mins=>$3)
      AND ((starts-interval '1 hour') AT TIME ZONE zone) <> wall AS valid,
      wall::date - ($4::timestamptz AT TIME ZONE zone)::date AS days FROM slot`,
    [`${date} ${start}`,court.zone,minutes,now]);
  ensure(r.valid, 'Hora local ambigua o inexistente.');
  ensure(r.days >= 0 && r.days < court.horizon && r.ends > now, 'Fuera del horizonte disponible.');
  return { starts: r.starts as Date, ends: r.ends as Date, minutes };
}

export async function configure(db: Tx, actor: Actor, input: Input) {
  owner(actor);
  const name = text(input.name);
  if (input.action === 'organization') {
    const slug = text(input.slug);
    ensure(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug), 'Dirección pública inválida.');
    const { rows: [org] } = await db.query('INSERT INTO organizations(name,slug) VALUES ($1,$2) RETURNING id',[name,slug]);
    await db.query("INSERT INTO memberships(org_id,user_id,role) VALUES($1,$2,'owner')",[org.id,actor.user]);
    return { id: org.id as string };
  }
  if (input.action === 'venue') {
    const zone = text(input.zone);
    ensure(Intl.supportedValuesOf('timeZone').includes(zone) || zone === 'UTC', 'Zona horaria IANA inválida.');
    const { rows: [venue] } = await db.query('INSERT INTO venues(org_id,name,zone) VALUES ($1,$2,$3) RETURNING id',[actor.org,name,zone]);
    return { id: venue.id as string };
  }
  const venueId = uuid(input.venueId);
  ensure((await db.query('SELECT 1 FROM venues WHERE org_id=$1 AND id=$2',[actor.org,venueId])).rowCount, 'Sede fuera de tu alcance.',403);
  const terms = courtTerms(input);
  if (!input.id) {
    const [created] = await drizzle(db).insert(courts).values({ ...terms, orgId: actor.org, venueId }).returning();
    ensure(created, 'No se guardó la cancha.',500);
    return { id: created.id };
  }
  const court = await lockCourt(db, actor, uuid(input.id));
  ensure(court.venueId === venueId, 'No se puede cambiar la sede.');
  current(input.version, court.version);
  await audit(db,actor,court.id,'court','',court);
  await drizzle(db).update(courts).set({ ...terms, version: court.version+1 }).where(eq(courts.id,court.id));
  return { id: court.id };
}

export async function releaseExpired(db: Tx, court: Court, now: Date) {
  await db.query("UPDATE bookings SET status='expired',version=version+1 WHERE court_id=$1 AND status='hold' AND expires<=$2",
    [court.id,now]);
}

export async function allocate(db: Tx, actor: Actor, court: Court, input: Input, now: Date, kind = 'confirmed',expires?:Date) {
  const slot = await interval(db, court, input, now);
  await releaseExpired(db,court,now);
  const block = kind === 'block';
  if (!block) await verifyDelivery(db,court,slot.starts,now);
  const details = block ? {name:'Fuera de servicio',notes:text(input.reason,200),contact:'',channel:'desk'} : person(input);
  const price = block ? 0 : rent(court.rate,slot.minutes);
  const [booking] = await drizzle(db).insert(bookings).values({
    ...details, orgId: actor.org, courtId: court.id, starts: slot.starts, ends: slot.ends,
    originalEnd: slot.ends, status: kind, price, policy: court, expires,
  }).returning();
  ensure(booking, 'No se guardó la ocupación.',500);
  if (kind==='confirmed') await account(db,booking);
  await audit(db, actor, booking.id, kind, text(input.reason,200,true));
  return booking;
}

export async function direct(db: Tx, actor: Actor, input: Input, readClock: ()=>Date) {
  const court = await lockCourt(db, actor, uuid(input.courtId));
  const now = readClock();
  const block = input.action === 'block';
  if (block) owner(actor);
  else {
    current(input.version, court.version);
  }
  const booking = await allocate(db,actor,court,input,now,block ? 'block' : 'confirmed');
  if (!block) await upfront(db,actor,booking,input,Math.min(booking.price,court.deposit));
  return {id: booking.id};
}

export async function amend(db: Tx, actor: Actor, input: Input, readClock: ()=>Date) {
  const { court, booking: b } = await lockedBooking(db,actor,input);
  const now = readClock();
  const cancel = input.action === 'cancel';
  ensure(!b.seriesId || cancel,'Para cambiar una visita de un horario fijo, omite esa fecha y reserva de nuevo.',409);
  ensure(b.status === 'confirmed' || (b.status === 'block' && cancel), 'La ocupación ya no se puede modificar.',409);
  if (b.status === 'block' || b.starts <= now) owner(actor);
  if (b.status!=='block') {
    const a = await balance(db,b.id);
    if (cancel && a.paid) owner(actor);
    if (!cancel) ensure(!a.paid && b.ends.getTime()===b.originalEnd.getTime(),'Hay pagos o extensiones registrados.',409);
  }
  const reason = text(input.reason,200,!cancel);
  await audit(db,actor,b.id,cancel ? 'cancel':'edit',reason,b);
  if (cancel) {
    if (b.seriesId) await db.query(`INSERT INTO omissions(series_id,local_day,reason)
      SELECT series_id,local_day,$2 FROM bookings WHERE id=$1`,[b.id,reason]);
    await db.query("UPDATE bookings SET status='cancelled',version=version+1 WHERE id=$1",[b.id]);
  } else {
    await releaseExpired(db,court,now);
    const slot = await interval(db,court,input,now);
    await verifyDelivery(db,court,slot.starts,now);
    await db.query('UPDATE visit_accounts SET responsible=$2,rent=$3 WHERE booking_id=$1',
      [b.id,person(input).name,rent(b.policy.rate,slot.minutes)]);
    await drizzle(db).update(bookings).set({ ...person(input), starts:slot.starts, ends:slot.ends, originalEnd:slot.ends,
      price:rent(b.policy.rate,slot.minutes),version:sql`version + 1` }).where(eq(bookings.id,b.id));
  }
  return { id:b.id };
}
