import type { Pool } from 'pg';
import { ensure, type Input, text, uuid, day } from '../domain/rules.ts';
import { member, once, transaction } from './common.ts';
import { amend, configure, direct, pilot } from './capacity.ts';

export function command(pool: Pool, user: string, key: string, input: Input, clock = () => new Date()) {
  return transaction(pool, async (db) => {
    const actor = await member(db,user,uuid(input.orgId));
    return once(db,user,actor.org,key,input,async () => {
      const action = text(input.action);
      if (['organization','venue','court'].includes(action)) return configure(db,actor,input);
      if (['book','block'].includes(action)) return direct(db,actor,input,clock());
      if (['edit','cancel'].includes(action)) return amend(db,actor,input,clock());
      ensure(false, 'Acción desconocida.');
    });
  });
}

export function agenda(pool: Pool,user: string,input: Input,now = new Date()) {
  return transaction(pool,async (db) => {
    const actor = await member(db,user,uuid(input.orgId));
    const scope = [actor.org,actor.venue];
    const date = day(input.date);
    const venues = (await db.query(`SELECT id,name,zone FROM venues
      WHERE org_id=$1 AND ($2::uuid IS NULL OR id=$2) ORDER BY name,id`,scope)).rows;
    const courts = (await db.query(`SELECT id,venue_id AS "venueId",name,open,close,step,rate,deposit,unit,tolerance,version
      FROM courts WHERE org_id=$1 AND ($2::uuid IS NULL OR venue_id=$2) ORDER BY name,id`,scope)).rows;
    const bookings = (await db.query(`SELECT b.id,b.court_id AS "courtId",b.name,b.contact,b.notes,b.channel,b.price,b.status,b.version,
      to_char(b.starts AT TIME ZONE v.zone,'HH24:MI') AS start,to_char(b.ends AT TIME ZONE v.zone,'HH24:MI') AS end,
      extract(epoch FROM b.ends-b.starts)::int/60 AS minutes
      FROM bookings b JOIN courts c ON b.court_id=c.id JOIN venues v ON v.id=c.venue_id
      WHERE b.org_id=$1 AND ($2::uuid IS NULL OR c.venue_id=$2) AND (b.starts AT TIME ZONE v.zone)::date=$3
      AND b.status NOT IN ('expired','cancelled') ORDER BY b.starts`,[...scope,date])).rows;
    return { venues, courts, bookings, horizon:pilot.horizon,
      today: new Intl.DateTimeFormat('sv-SE',{timeZone:venues[0]?.zone ?? 'UTC'}).format(now) };
  });
}
