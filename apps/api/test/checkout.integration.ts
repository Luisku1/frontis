import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, {type TestContext} from 'node:test';
import { checkout, notify, reconcile, refundOnline } from '../src/application/checkout.ts';
import { requestSlot, track } from '../src/application/requests.ts';
import { agenda } from '../src/application/operations.ts';
import type { Gateway, VerifiedPayment } from '../src/infrastructure/preferences.ts';
import { fixture } from './fixture.ts';

async function setup(t:TestContext, start='10:00') {
  const f = await fixture(t);
  const {pool,booking,run,now,orgId,slug,user} = f;
  const guest = await requestSlot(pool,randomUUID(),slug,randomUUID(),{...booking,start,action:'request'},now);
  await run({id:guest.id,action:'requestDeposit',version:1,amount:1200});
  const p:VerifiedPayment = {seller:'123',id:String(BigInt('0x'+orgId.slice(0,8))),status:'approved',detail:'accredited',
    cents:1200,reference:'',live:false,refunded:0,currency:'MXN'};
  const calls = {creates:0,keys:new Set<string>(),lose:false,lookups:0};
  const gateway:Gateway = {
    seller:'123',
    async create(input) {
      calls.creates++;
      assert.equal(input.cents,1200);
      p.reference=input.reference;
      // Otra conexión ya puede leer el intento durante la llamada al proveedor.
      assert.equal((await pool.query('SELECT 1 FROM attempts WHERE id=$1',[input.reference])).rowCount,1);
      if (calls.lose) throw new Error('interrupción');
      return {id:'pref',url:'https://example.test/'};
    },
    async payment(){calls.lookups++;return {...p};},
    async find(){return [p.id];},
    verify(_id,_request,signature){return signature==='valid';},
    async refund(_id,key){calls.keys.add(key);return {id:'77',status:'approved'};},
  };
  const g = new Map([[orgId,gateway]]);
  const clock = ()=>new Date(now);
  const key = randomUUID();
  const startPay = () => checkout(pool,g,guest.token,key,clock);
  const event = (signature='valid')=>notify(pool,g,orgId,p.id,'req',signature,clock);
  const read = (as=user)=>agenda(pool,as,{orgId,date:booking.date},now);
  return {...f,guest,p,calls,g,clock,startPay,event,read};
}

test('checkout local y webhook verificado, pago único ante desorden y duplicación',async t=>{
  const {startPay,event,read,guest,now,p,pool,calls,run,booking} = await setup(t);
  await assert.rejects(checkout(pool,new Map(),guest.token,randomUUID()),{status:503});
  const attempt = await startPay();
  assert.deepEqual(await startPay(),attempt);
  assert.equal(calls.creates,1);
  await assert.rejects(run(booking));
  await assert.rejects(run({action:'reject',id:guest.id,version:2}),{status:409});
  await assert.rejects(event('bad'),{status:401});
  assert.equal(calls.lookups,0);
  const good = {...p};
  for (const field of [{seller:'444'},{live:true},{currency:'USD'},{cents:500},{reference:randomUUID()}]){
    Object.assign(p,field);
    await assert.rejects(event());
    Object.assign(p,good);
  }
  p.status='pending';
  assert.equal(await event(),'unapplied');
  assert.equal((await read()).bookings[0].status,'hold');
  p.status='approved';
  await Promise.all([event(),event()]);
  p.status='pending';
  await event();
  const {bookings} = await read();
  assert.equal(bookings.length,1);
  assert.equal(bookings[0].account.paid,1200);
  assert.equal(bookings[0].account.payments.length,1);
  assert.equal((await track(pool,guest.token,now)).status,'approved');
  await assert.rejects(run({action:'payment',kind:'payment',amount:100,method:'terminal',reference:p.id,
    id:bookings[0].id,version:bookings[0].version}),{code:'23505'});
});

test('la cancelación de un anticipo verificado exige comprobación y no se liquida como manual',async t=>{
  const {startPay,event,read,pool,g,user,orgId,p,run} = await setup(t);
  await startPay();
  await event();
  const b = (await read()).bookings[0];
  const refund = ()=>refundOnline(pool,g,user,orgId,p.id,'Cierre');
  await assert.rejects(refund(),{status:409});
  await run({action:'cancel',id:b.id,version:b.version,reason:'Cierre'});
  await assert.rejects(run({action:'refund',id:b.id,version:b.version+1,reference:'falso',reason:'Cierre'}),{status:409});
  p.status='refunded';
  p.refunded=p.cents;
  await Promise.all([refund(),refund()]);
  assert.deepEqual((await read()).refunds,[]);
  assert.equal((await pool.query("SELECT 1 FROM payments WHERE booking_id=$1 AND kind='refund'",[b.id])).rowCount,1);
});

test('pérdida de respuesta de Preferences se recupera por referencia sin reenviar POST',async t=>{
  const {startPay,calls,p,pool,g,user,orgId,manager,clock,read} = await setup(t);
  calls.lose=true;
  await assert.rejects(startPay(),/interrupción/);
  await assert.rejects(startPay(),{status:409});
  assert.equal(calls.creates,1);
  await assert.rejects(reconcile(pool,g,manager,orgId,p.reference,clock),{status:403});
  assert.deepEqual(await reconcile(pool,g,user,orgId,p.reference,clock),['applied']);
  assert.equal((await read()).bookings[0].account.paid,1200);
});

test('expiración simultánea con reserva directa y pago tardío conserva dinero en revisión hasta devolución comprobada',async t=>{
  const {startPay,p,pool,g,user,orgId,manager,now,run,booking,event,read,calls} = await setup(t);
  await startPay();
  now.setUTCMinutes(15);
  const [late,other] = await Promise.all([event(),run(booking)]);
  assert.equal(late,'Fuera de retención');
  await event();
  const state = await read();
  assert.equal(state.bookings.length,1);
  assert.equal(state.bookings[0].id,other.id);
  assert.equal(state.bookings[0].account.paid,0);
  assert.equal(state.reviews.length,1);
  assert.equal((await read(manager)).reviews.length,0);
  const refund = (who=user)=>refundOnline(pool,g,who,orgId,p.id,'Sin horario');
  await assert.rejects(refund(manager),{status:403});
  await assert.rejects(refund(),{status:409});
  assert.equal((await read()).reviews.length,1);
  p.status='refunded';
  p.refunded=p.cents;
  assert.equal(await refund(),'77');
  assert.equal(await refund(),'77');
  assert.equal(calls.keys.size,1);
  assert.equal((await read()).reviews.length,0);
});

test('una visita que vence durante checkout impide confirmar automáticamente el siguiente turno',async t=>{
  const {booking,run,now,startPay,event,read} = await setup(t,'09:00');
  const {id} = await run({...booking,start:'08:00',minutes:30});
  await run({action:'start',id,version:1});
  now.setUTCMinutes(25);
  await startPay();
  now.setUTCMinutes(30);
  assert.equal(await event(),'Falta verificar entrega');
  const state = await read();
  assert.equal(state.bookings.length,1);
  assert.equal(state.bookings[0].status,'active');
  assert.equal(state.reviews[0].cents,1200);
});
