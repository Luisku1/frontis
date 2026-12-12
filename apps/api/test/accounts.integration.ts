import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { agenda } from '../src/application/operations.ts';
import { fixture } from './fixture.ts';

test('anticipo, cobro concurrente, respuesta perdida y corrección con trazabilidad', async t => {
  const {pool,user,orgId,manager,booking,run,terms,now} = await fixture(t);
  await run({...terms,id:booking.courtId,version:1,deposit:500});
  const creation = {...booking,version:2};
  await assert.rejects(run({...creation,reason:'Excepción'},randomUUID(),manager),{status:403});
  await assert.rejects(run(creation));
  const {id} = await run({...creation,advance:500,method:'cash'});
  const payment = {id,action:'payment',kind:'payment',method:'terminal',reference:'folio1',amount:1234,version:1};
  const key = randomUUID();
  await Promise.all([run(payment,key),run(payment,key)]);
  await run(payment,key);
  await assert.rejects(run({...payment,amount:2000},key),{code:'DUPLICATE'});
  await assert.rejects(run({...payment,version:2}),{code:'23505'});
  await assert.rejects(run({...payment,version:2,amount:33333}));
  const read = async () => (await agenda(pool,user,{orgId,date:booking.date},now)).bookings[0].account;
  const a = await read();
  assert.equal(a.paid,1734);
  assert.equal(a.payments.length,2);
  const correction = {action:'reverse',id,version:2,paymentId:a.payments[1].id,reason:'Duplicado externo'};
  await assert.rejects(run(correction,randomUUID(),manager),{status:403});
  await run(correction);
  const b = await read();
  assert.equal(b.paid,500);
  assert.equal(b.payments.length,3);
  assert.equal(b.payments[2].reverses,correction.paymentId);
  await assert.rejects(pool.query('DELETE FROM payments WHERE booking_id=$1',[id]),{code:'42501'});
  assert.equal((await pool.query("SELECT actor FROM activity WHERE resource=$1 AND action='reverse'",[id])).rows[0].actor,user);
});

test('extensión con snapshot, cálculo acumulado, cierre físico con deuda', async t => {
  const {pool,user,orgId,booking,run,terms,now} = await fixture(t);
  const {id} = await run({...booking,start:'08:00'});
  await run({...terms,id:booking.courtId,version:1,rate:2000,unit:0});
  await run({id,version:1,action:'start'});
  const change = {id,version:2,action:'extend',minutes:10};
  const key = randomUUID();
  await run(change,key);
  await run(change,key);
  await run({...change,version:3});
  now.setUTCHours(15,21);
  await assert.rejects(run({...change,version:4}),{status:409});
  await run({id,version:4,action:'close'});
  const [b] = (await agenda(pool,user,{orgId,date:booking.date},now)).bookings;
  assert.equal(b.status,'closed');
  assert.equal(b.end,'09:20');
  assert.equal(b.account.extra,16667);
  assert.equal(b.account.balance,50000);
});

test('extensión y nueva reserva compiten por la misma capacidad, rollback conserva cargos', async t => {
  const {pool,user,orgId,booking,run,now} = await fixture(t);
  const {id} = await run(booking);
  const extra = {action:'extend',id,version:1,minutes:30};
  const pair = await Promise.allSettled([run(extra),run({...booking,start:'11:00'})]);
  assert.equal(pair.filter(r=>r.status==='fulfilled').length,1);
  await run({...booking,start:'12:00'});
  const won = pair[0]?.status==='fulfilled';
  await assert.rejects(run({...extra,version:won?2:1,minutes:90}),/court_capacity/i);
  const [b] = (await agenda(pool,user,{orgId,date:booking.date},now)).bookings;
  assert.equal(b.end,won?'11:30':'11:00');
  assert.equal(b.account.extra,won?16667:0);
});

test('cancelación pagada libera capacidad y conserva devolución hasta confirmación del propietario', async t => {
  const {pool,user,orgId,booking,run,now,manager} = await fixture(t);
  const {id} = await run({...booking,advance:1000,method:'cash'});
  const cancel = {id,action:'cancel',reason:'Lluvia',version:1};
  await assert.rejects(run(cancel,randomUUID(),manager),{status:403});
  await run(cancel);
  await run(booking);
  const pending = async () => (await agenda(pool,user,{orgId,date:booking.date},now)).refunds;
  assert.equal((await pending())[0].amount,1000);
  const refund = {...cancel,action:'refund',version:2,reference:'comprobante'};
  await assert.rejects(run(refund,randomUUID(),manager),{status:403});
  const key = randomUUID();
  await run(refund,key);
  await run(refund,key);
  assert.deepEqual(await pending(),[]);
  assert.equal((await pool.query('SELECT count(*)::int n FROM payments WHERE booking_id=$1',[id])).rows[0].n,2);
});
