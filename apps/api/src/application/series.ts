import { type Actor, type Tx, audit, current, owner } from './common.ts';
import { type Court, allocate, interval, lockCourt, pilot, releaseExpired } from './capacity.ts';
import { type Input, Problem, day, ensure, person, text, uuid } from '../domain/rules.ts';

type Series = {
  id:string; policy:Court; customer:Input; first:string; start:string; minutes:number; through:string;
};

// Trabajar con fechas civiles. Cada hora local se convierte por separado en interval().
async function range(db:Tx,court:Court,now:Date,first:string,renewing?:Series) {
  const {rows:[row]} = await db.query(`WITH bounds AS (
    SELECT ($1::timestamptz AT TIME ZONE $2)::date AS today
  ) SELECT (today+$3::int-1)::text AS last,
    ARRAY(SELECT (today+n)::text FROM generate_series(0,$3::int-1) n
    WHERE today+n >= $4::date AND (today+n-$4::date)%7=0
      AND ($5::date IS NULL OR (today+n>$5::date AND
        ((today+n+$6::time) AT TIME ZONE $2)>$1::timestamptz)) ORDER BY n) AS days FROM bounds`,
    [now,court.zone,court.horizon,first,renewing?.through,renewing?.start]);
  return row as {last:string;days:string[]};
}

async function expand(db:Tx,actor:Actor,s:Series,dates:string[],now:Date) {
  const conflicts:string[] = [];
  await releaseExpired(db,s.policy,now);
  for (const date of dates) {
    const input = {...s.customer,start:s.start,date,minutes:s.minutes};
    const slot = await interval(db,s.policy,input,now);
    const overlap = await db.query(`SELECT 1 FROM bookings WHERE court_id=$1 AND status NOT IN ('cancelled','expired')
      AND tstzrange(starts,ends,'[)') && tstzrange($2,$3,'[)')`,[s.policy.id,slot.starts,slot.ends]);
    if (overlap.rowCount) {
      conflicts.push(date);
      continue;
    }
    const b = await allocate(db,actor,s.policy,input,now);
    await db.query('UPDATE bookings SET series_id=$2,local_day=$3 WHERE id=$1',[b.id,s.id,date]);
  }
  if (conflicts.length) {
    const error = new Problem('Hay horarios ocupados. Revisa y marca las fechas que deseas omitir.',409,'SERIES_CONFLICT');
    error.dates = conflicts;
    throw error;
  }
}

export async function createSeries(db:Tx,actor:Actor,input:Input,clock:()=>Date) {
  const court = await lockCourt(db,actor,uuid(input.courtId));
  const now = clock();
  current(input.version,court.version);
  if (court.deposit) owner(actor);
  const reason = text(input.reason,200,!court.deposit);
  const customer = person(input);
  const first = day(input.date);
  const {minutes} = await interval(db,court,input,now);
  const start = text(input.start);
  const {days,last} = await range(db,court,now,first);
  ensure(Array.isArray(input.omit),'Faltan las fechas omitidas.');
  const omit = new Set(input.omit.map(day));
  ensure([...omit].every(d=>days.includes(d)) && omit.size<days.length,'Revisa las fechas omitidas.');
  const {rows:[series]} = await db.query(`INSERT INTO weekly_series
    (org_id,court_id,first_day,local_start,minutes,through_day,customer,policy)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,[actor.org,court.id,first,start,minutes,last,customer,court]);
  const id:string = series.id;
  for (const d of omit) {
    await db.query("INSERT INTO omissions VALUES ($1,$2,'Omisión explícita')",[id,d]);
  }
  await expand(db,actor,{id,policy:court,customer,first,start,minutes,through:last},days.filter(d=>!omit.has(d)),now);
  // Evitar dos compromisos indefinidos solapados aunque al primero se le haya omitido alguna visita.
  const recurring = await db.query(`SELECT 1 FROM weekly_series WHERE court_id=$1 AND active AND id<>$2
    AND extract(isodow FROM first_day)=extract(isodow FROM $3::date)
    AND local_start < $4::time+make_interval(mins=>$5)
    AND local_start+make_interval(mins=>minutes)>$4::time`,[court.id,id,first,start,minutes]);
  ensure(!recurring.rowCount,'Ya existe un horario fijo que coincide con el que elegiste.',409);
  await audit(db,actor,id,'series',reason);
  return {id};
}

// Solo las canchas pendientes requieren bloqueo. Tras esperar se vuelve a leer
// la serie en READ COMMITTED para observar renovaciones o cancelaciones ajenas.
export async function renew(db:Tx,org:string,venue:string|null,now:Date) {
  const pending = await db.query(`SELECT DISTINCT s.court_id FROM weekly_series s
    JOIN courts c ON c.id=s.court_id JOIN venues v ON v.id=c.venue_id
    WHERE s.org_id=$1 AND ($2::uuid IS NULL OR c.venue_id=$2) AND s.active
    AND s.through_day < ($3::timestamptz AT TIME ZONE v.zone)::date+$4::int-1 ORDER BY s.court_id`,
    [org,venue,now,pilot.horizon]);
  const actor = {org,venue,user:'series',owner:false};
  for (const row of pending.rows) {
    await lockCourt(db,actor,row.court_id);
    const series = await db.query<Series>(`SELECT id,policy,customer,first_day::text AS first,
      to_char(local_start,'HH24:MI') AS start,minutes,through_day::text AS through
      FROM weekly_series WHERE active AND court_id=$1 ORDER BY id FOR UPDATE`,[row.court_id]);
    for (const s of series.rows) {
      const {days,last} = await range(db,s.policy,now,s.first,s);
      if (s.through>=last) continue;
      await expand(db,actor,s,days,now);
      await db.query('UPDATE weekly_series SET through_day=$2 WHERE id=$1',[s.id,last]);
    }
  }
}

export async function cancelSeries(db:Tx,actor:Actor,input:Input,clock:()=>Date) {
  const id = uuid(input.id);
  const reason = text(input.reason,200);
  const {rows:[s]} = await db.query('SELECT court_id FROM weekly_series WHERE org_id=$1 AND id=$2',[actor.org,id]);
  ensure(s,'No tienes acceso a este horario fijo.',403);
  await lockCourt(db,actor,s.court_id);
  const stopped = await db.query('UPDATE weekly_series SET active=false WHERE id=$1 AND active',[id]);
  ensure(stopped.rowCount,'Este horario fijo ya se canceló.',409);
  await db.query(`UPDATE bookings b SET status='cancelled',version=version+1 WHERE b.series_id=$1
    AND b.status='confirmed' AND b.starts>$2 AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.booking_id=b.id)`,
    [id,clock()]);
  await audit(db,actor,id,'cancelSeries',reason);
  return {id};
}

export async function listSeries(db:Tx,actor:Actor) {
  return (await db.query(`SELECT s.id,s.court_id AS "courtId",s.customer->>'name' AS name,s.first_day::text AS date,
    to_char(s.local_start,'HH24:MI') AS start,s.minutes,s.active,
    ARRAY(SELECT local_day::text FROM omissions WHERE series_id=s.id ORDER BY local_day) AS omissions
    FROM weekly_series s JOIN courts c ON c.id=s.court_id
    WHERE s.org_id=$1 AND ($2::uuid IS NULL OR c.venue_id=$2) ORDER BY s.active DESC,s.first_day,s.id`,
    [actor.org,actor.venue])).rows;
}
