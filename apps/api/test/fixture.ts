import { randomUUID } from 'node:crypto';
import type { TestContext } from 'node:test';
import type { Input } from '../src/domain/rules.ts';
import { command } from '../src/application/operations.ts';
import { testPool } from './support.ts';

export async function fixture(t: TestContext) {
  const pool = await testPool(t);
  const orgId = randomUUID();
  const user = randomUUID();
  const manager = randomUUID();
  const slug = `club-${orgId}`;
  for (const id of [user,manager]) await pool.query('INSERT INTO "user"(id,email,name) VALUES($1,$2,$3)',[id,`${id}@example.test`,'Prueba']);
  await pool.query('INSERT INTO organizations(id,name,slug) VALUES ($1,$2,$3)',[orgId,'Club',slug]);
  const venueId = randomUUID();
  await pool.query("INSERT INTO venues (id,org_id,name,zone) VALUES ($1,$2,'Centro','America/Mexico_City')",[venueId,orgId]);
  await pool.query(`INSERT INTO memberships(org_id,user_id,role,venue_id)
    VALUES ($1,$2,'owner',NULL),($1,$3,'manager',$4)`,[orgId,user,manager,venueId]);
  const now = new Date('2026-07-15T14:00:00Z'); // 08:00 local
  const run = (body: Input, key: string = randomUUID(), who = user) => command(pool,who,key,{orgId,...body},()=>new Date(now));
  const terms = { action:'court', venueId, name:'Frontón', open:'06:00', close:'23:00', step:30,
    rate:33333, deposit:0, unit:30,tolerance:5 };
  const {id:courtId} = await run(terms);
  const booking = { action:'book',courtId,date:'2026-07-15',start:'10:00',minutes:60,version:1,
    name:'Prueba',contact:'00000',channel:'desk' };
  return {pool,run,user,manager,slug,orgId,venueId,courtId,terms,booking,now};
}
