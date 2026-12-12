import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { agenda } from '../src/application/operations.ts';
import { published, requestSlot, track } from '../src/application/requests.ts';
import { fixture } from './fixture.ts';

test('inhabilitar y reabrir por horario sin aceptar solicitudes ni mostrar el motivo', async t => {
  const {pool,booking,run,slug,now,manager} = await fixture(t);
  const block = {...booking,action:'block',reason:'Privado'};
  await assert.rejects(run(block,randomUUID(),manager),{status:403});
  const {id} = await run(block);
  const page = await published(pool,slug,booking.date,now);
  assert.equal(page.busy[0].disabled,true);
  assert.ok(!JSON.stringify(page).includes('Privado'));
  for (const action of ['wait','request']) {
    await assert.rejects(requestSlot(pool,randomUUID(),slug,randomUUID(),{...booking,action},now),{status:409});
  }
  await assert.rejects(run(booking));
  await run({id,version:1,action:'cancel',reason:'Concluido'});
  await run(booking);
});

test('solicitudes simultáneas, aprobación concurrente, seguimiento privado y espera sin cargo', async t => {
  const {pool,booking,run,slug,now,orgId,user} = await fixture(t);
  const secret = randomUUID();
  const ask = (action = 'request') => requestSlot(pool,secret,slug,randomUUID(),{...booking,action},now);
  const [a,b] = await Promise.all([ask(),ask()]);
  assert.equal((await published(pool,slug,booking.date,now)).busy.length,0);
  const approvals = await Promise.allSettled([a,b].map(({id})=>run({id,version:1,action:'approve'})));
  assert.equal(approvals.filter(r=>r.status==='fulfilled').length,1);
  const visible = await published(pool,slug,booking.date,now);
  assert.equal(visible.busy.length,1);
  assert.ok(!JSON.stringify(visible).includes(booking.contact));
  const waiting = await ask('wait');
  const info = await track(pool,waiting.token,now);
  assert.equal(info.status,'waiting');
  for (const key of ['name','contact','orgId','venueId','id']) assert.ok(!(key in info));
  await assert.rejects(track(pool,randomUUID(),now),{status:404});
  await assert.rejects(run({action:'requestDeposit',amount:100,id:waiting.id,version:1}));
  const state = await agenda(pool,user,{orgId,date:booking.date},now);
  assert.equal(state.requests.length,2);
  assert.ok(state.requests.every(r => r.occupied === true));
  assert.equal(state.bookings.length,1);
  assert.equal((await track(pool,waiting.token,new Date('2026-07-15T16:00Z'))).status,'expired');
});

test('la bandeja indica la ocupación de cada solicitud aunque se consulte otro día', async t => {
  const {pool,booking,run,slug,now,orgId,user} = await fixture(t);
  const {id} = await run(booking);
  const ask = (start:string, action:string) => requestSlot(pool,randomUUID(),slug,randomUUID(),
    {...booking,start,action},now);
  const overlap = await ask('09:30','wait');
  const adjacent = await ask('11:00','request');
  const list = async () => (await agenda(pool,user,{orgId,date:'2026-07-16'},now)).requests;
  const items = await list();
  assert.equal(items.find(r=>r.id===overlap.id).occupied,true);
  assert.equal(items.find(r=>r.id===adjacent.id).occupied,false);
  await run({action:'cancel',id,version:1,reason:'Liberar turno'});
  assert.equal((await list()).find(r=>r.id===overlap.id).occupied,false);
});

test('la visita vencida exige entrega, conserva confirmadas y permite reevaluar después del cierre', async t => {
  const {pool,booking,run,slug,now,orgId,user} = await fixture(t);
  const {id} = await run({...booking,start:'08:00'});
  const next = await run({...booking,start:'09:00',minutes:30});
  await run({action:'start',id,version:1});
  const pending = await requestSlot(pool,randomUUID(),slug,randomUUID(),{...booking,action:'request',start:'09:30'},now);
  now.setUTCHours(15,1);
  const state = await agenda(pool,user,{orgId,date:booking.date},now);
  assert.equal(state.bookings.find(b=>b.id===next.id).incident,true);
  const approve = {action:'approve',id:pending.id,version:1};
  await assert.rejects(run(approve),{code:'DELIVERY'});
  await assert.rejects(run({action:'start',id:next.id,version:1}),{code:'DELIVERY'});
  await run({...booking,date:'2026-07-16'});
  await run({action:'close',id,version:2});
  await run(approve);
  await run({action:'start',id:next.id,version:1});
  assert.equal((await track(pool,pending.token,now)).status,'approved');
});
