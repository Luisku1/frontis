import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { agenda } from '../src/application/operations.ts';
import { fixture } from './fixture.ts';

test('dos altas incompatibles, contigua, otra cancha, rollback y cancelación', async t => {
  const {run,pool,terms,booking,orgId} = await fixture(t);
  const attempts = await Promise.allSettled([run(booking),run({...booking,start:'10:30'})]);
  assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
  const failure = attempts.find(r=>r.status==='rejected');
  assert.equal(failure?.reason.cause?.code ?? failure?.reason.code,'23P01');
  const { rows } = await pool.query('SELECT id FROM bookings WHERE org_id=$1',[orgId]);
  assert.equal(rows.length,1);
  await run({action:'cancel',id:rows[0].id,version:1,reason:'Corrección'});
  await run(booking);
  await run({...booking,start:'11:00'});
  const other = await run({...terms,name:'Otra'});
  await run({...booking,courtId:other.id});
  await assert.rejects(run({...booking,action:'block',reason:'Reparación'}));
  assert.equal((await pool.query('SELECT FROM bookings WHERE org_id=$1 AND status=$2',[orgId,'confirmed'])).rowCount,3);
  await assert.rejects(pool.query("UPDATE bookings SET ends=starts WHERE org_id=$1",[orgId]));
});

test('permiso por organización y sede, precio y política capturados, reintento con misma clave', async t => {
  const {run,pool,terms,booking,orgId,user,manager} = await fixture(t);
  const other = await fixture(t);
  const query = {orgId,date:booking.date};
  await assert.rejects(agenda(pool,other.user,query),{status:403});
  await assert.rejects(run({...booking,role:'owner'},randomUUID(),other.user),{status:403});
  await assert.rejects(run({...terms,role:'owner'},randomUUID(),manager),{status:403});
  const {id:venueId} = await run({action:'venue',name:'Sur',zone:'America/Mexico_City'});
  const {id:courtId} = await run({...terms,venueId});
  await assert.rejects(run({...booking,courtId},randomUUID(),manager),{status:403});
  const key = randomUUID();
  const cmd = {...booking,price:1,orgId};
  const [first,retry] = await Promise.all([run(cmd,key,manager),run(cmd,key,manager)]);
  assert.equal(first.id,retry.id);
  await assert.rejects(run({...cmd,minutes:30},key,manager),{status:409});
  await run({...terms,id:booking.courtId,rate:70000,version:1});
  const {bookings, courts} = await agenda(pool,manager,query);
  assert.equal(courts.length,1);
  assert.equal(bookings.length,1);
  assert.equal(bookings[0].price,33333);
  await run({...booking,action:'edit',id:first.id,minutes:30});
  assert.equal((await agenda(pool,user,query)).bookings[0].price,16667);
  await assert.rejects(run({...booking,action:'cancel',id:first.id,reason:'Versión obsoleta'}),{status:409});
  await assert.rejects(run({...booking,version:2,minutes:-5}));
});
