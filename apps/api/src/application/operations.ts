import type { Pool } from 'pg';
import { ensure, type Input, text, uuid, day } from '../domain/rules.ts';
import { member, once, transaction } from './common.ts';
import { amend, configure, direct, pilot, lockedBooking, releaseExpired, verifyDelivery } from './capacity.ts';
import { reviews } from './checkout.ts';
import { cancelSeries, createSeries, listSeries, renew } from './series.ts';
import { extend, pendingRefunds, settle } from './accounts.ts';
import { decide, inbox, visit } from './requests.ts';

export function command(pool: Pool, user: string, key: string, input: Input, clock = () => new Date()) {
  return transaction(pool, async (db) => {
    const actor = await member(db,user,uuid(input.orgId));
    return once(db,user,actor.org,key,{...input,scope:actor.venue,owner:actor.owner},async () => {
      const action = text(input.action);
      if (action==='cancelSeries') return cancelSeries(db,actor,input,clock);
      if (['book','block','approve','edit','series','extend'].includes(action)) {
        await renew(db,actor.org,actor.venue,clock());
      }
      if (action==='series') return createSeries(db,actor,input,clock());
      if (['payment','extend','refund','reverse'].includes(action)) {
        const {booking,court} = await lockedBooking(db,actor,input);
        if (action !== 'extend') return settle(db,actor,booking,input);
        const now = clock();
        await releaseExpired(db,court,now);
        await verifyDelivery(db,court,booking.starts,now);
        return extend(db,actor,court,booking,input,now);
      }
      if (['start','close'].includes(action)) return visit(db,actor,input,clock());
      if (['approve','reject','requestDeposit'].includes(action)) return decide(db,actor,input,clock());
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
    await renew(db,actor.org,actor.venue,now);
    const venues = (await db.query(`SELECT id,name,zone FROM venues
      WHERE org_id=$1 AND ($2::uuid IS NULL OR id=$2) ORDER BY name,id`,scope)).rows;
    const courts = (await db.query(`SELECT id,venue_id AS "venueId",name,open,close,step,rate,deposit,unit,tolerance,version
      FROM courts WHERE org_id=$1 AND ($2::uuid IS NULL OR venue_id=$2) ORDER BY name,id`,scope)).rows;
    const bookings = (await db.query(`SELECT b.id,b.court_id AS "courtId",b.series_id AS "seriesId",b.name,b.contact,b.notes,b.channel,b.price,b.status,b.version,
      to_char(b.starts AT TIME ZONE v.zone,'HH24:MI') AS start,to_char(b.ends AT TIME ZONE v.zone,'HH24:MI') AS end,
      extract(epoch FROM b.ends-b.starts)::int/60 AS minutes,b.actual_start AS "actualStart",b.actual_end AS "actualEnd",
      extract(epoch FROM b.original_end-b.starts)::int/60 AS "originalMinutes",
      CASE WHEN a.booking_id IS NULL THEN NULL ELSE jsonb_build_object('total',a.total,'extra',a.extra,
        'paid',a.paid,'balance',a.total-a.paid,'payments',a.payments,'refundDue',0) END AS account,
      (b.status='confirmed' AND b.ends>$4 AND b.starts<=$4::timestamptz+make_interval(mins=>c.step)
        AND EXISTS (SELECT 1 FROM bookings old WHERE old.court_id=c.id AND old.status='active' AND old.ends<=$4)) AS incident
      FROM bookings b JOIN courts c ON b.court_id=c.id JOIN venues v ON v.id=c.venue_id
      LEFT JOIN balances a ON a.booking_id=b.id
      WHERE b.org_id=$1 AND ($2::uuid IS NULL OR c.venue_id=$2) AND (b.starts AT TIME ZONE v.zone)::date=$3
      AND b.status NOT IN ('expired','cancelled') AND (b.status<>'hold' OR b.expires>$4)
      ORDER BY b.starts`,[...scope,date,now])).rows;
    return { venues, courts, bookings, series:await listSeries(db,actor), reviews:await reviews(db,actor),
      refunds:await pendingRefunds(db,actor),requests:await inbox(db,actor,now), horizon:pilot.horizon,
      today: new Intl.DateTimeFormat('sv-SE',{timeZone:venues[0]?.zone ?? 'UTC'}).format(now) };
  });
}
