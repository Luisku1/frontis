import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { agenda } from '../src/application/operations.ts';
import { published } from '../src/application/requests.ts';
import { fixture } from './fixture.ts';

test('serie semanal y alta simultáneas solo pueden ganar una vez, sin series parciales',async t=>{
  const {pool,orgId,run,booking} = await fixture(t);
  const result = await Promise.allSettled([run({...booking,action:'series',omit:[]}),run({...booking,date:'2026-07-29'})]);
  assert.equal(result.filter(r=>r.status==='fulfilled').length,1);
  const won = result[0]?.status==='fulfilled';
  const count = await pool.query('SELECT 1 FROM weekly_series WHERE org_id=$1',[orgId]);
  assert.equal(count.rowCount,won?1:0);
  assert.equal((await pool.query('SELECT 1 FROM visit_accounts WHERE org_id=$1',[orgId])).rowCount,won?9:1);
});

test('conflicto explícito, feriado, omisión individual y expansión concurrente antes de publicar',async t=>{
  const {pool,orgId,user,run,booking,now,slug} = await fixture(t);
  const conflict = '2026-07-22';
  const first = await run({...booking,date:conflict});
  const series = {...booking,action:'series',omit:['2026-08-05']};
  await assert.rejects(run(series),{code:'SERIES_CONFLICT',dates:[conflict]});
  series.omit.push(conflict);
  const key = randomUUID();
  const [{id},retry] = await Promise.all([run(series,key),run(series,key)]);
  assert.equal(id,retry.id);
  const read = (date:string)=>agenda(pool,user,{orgId,date},now);
  const current = (await read(booking.date)).bookings[0];
  assert.equal(current.seriesId,id);
  assert.equal(current.account.total,33333);
  await assert.rejects(run({...booking,id:current.id,action:'edit'}),{status:409});
  await run({action:'cancel',id:current.id,version:1,reason:'Vacaciones'});
  assert.equal((await read(conflict)).bookings[0].id,first.id);
  await run({action:'cancel',id:first.id,version:1,reason:'Cambio'});
  assert.deepEqual((await read(booking.date)).series[0].omissions,[booking.date,conflict,'2026-08-05']);
  await assert.rejects(run({...series,omit:[]}),{status:409});
  const date = '2026-09-16';
  assert.equal((await published(pool,slug,date,now)).venues.length,0);
  now.setUTCDate(22);
  const [a,b,other] = await Promise.all([published(pool,slug,date,now),read(date),
    run({...booking,date}).then(()=>false,()=>true)]);
  assert.equal(a.busy.length,1);
  assert.equal(b.bookings[0].seriesId,id);
  assert.ok(other);
  assert.equal((await read(conflict)).bookings.length,0);
  assert.equal((await read('2026-08-05')).bookings.length,0);
  assert.equal((await pool.query('SELECT FROM bookings WHERE series_id=$1',[id])).rowCount,8);
});

test('tras inactividad mayor al horizonte no crear visitas retroactivas ni impedir abrir la agenda',async t=>{
  const {pool,orgId,user,run,booking,now} = await fixture(t);
  await run({...booking,action:'series',omit:[]});
  now.setTime(Date.parse('2026-10-14T19:00:00Z'));
  const read = (date:string)=>agenda(pool,user,{orgId,date},now);
  assert.equal((await read('2026-10-14')).bookings.length,0);
  assert.equal((await read('2026-10-21')).bookings.length,1);
});

test('cancelación de serie conserva historia y pagos, revocación de renovaciones e independencia por sede',async t=>{
  const {pool,orgId,user,manager,run,booking,now,terms} = await fixture(t);
  const {id:venueId} = await run({action:'venue',name:'Otra',zone:'America/Mexico_City'});
  const {id:courtId} = await run({...terms,venueId});
  const {id} = await run({...booking,courtId,action:'series',omit:[]});
  const read = (date:string,who=user)=>agenda(pool,who,{orgId,date},now);
  assert.deepEqual((await read(booking.date,manager)).series,[]);
  const paid = (await read('2026-07-22')).bookings[0];
  await run({action:'payment',id:paid.id,version:1,amount:600,kind:'deposit',method:'cash'});
  now.setUTCDate(16);
  const cancel = {id,action:'cancelSeries',reason:'Acuerdo'};
  await assert.rejects(run(cancel,randomUUID(),manager),{status:403});
  await run(cancel);
  assert.equal((await read(booking.date)).bookings[0].status,'confirmed');
  assert.equal((await read('2026-07-22')).bookings[0].account.paid,600);
  assert.equal((await read('2026-07-29')).bookings.length,0);
  now.setUTCMonth(8);
  const next = await read('2026-09-16');
  assert.equal(next.series[0].active,false);
  assert.equal(next.bookings.length,0);
});

test('misma hora civil a través del cambio de huso estacional y excepción de anticipo explícita',async t=>{
  const {pool,run,booking,terms,now} = await fixture(t);
  const {id:venueId} = await run({action:'venue',name:'Frontera',zone:'America/Tijuana'});
  const {id:courtId} = await run({...terms,venueId,deposit:500});
  now.setTime(Date.parse('2026-10-20T15:00:00Z'));
  const series = {...booking,action:'series',courtId,date:'2026-10-25',omit:[]};
  await assert.rejects(run(series));
  const {id} = await run({...series,reason:'Anticipo exento por propietario'});
  const {rows} = await pool.query('SELECT starts FROM bookings WHERE series_id=$1 ORDER BY starts',[id]);
  assert.equal(rows[0].starts.toISOString(),'2026-10-25T17:00:00.000Z');
  assert.equal(rows[1].starts.toISOString(),'2026-11-01T18:00:00.000Z');
});
