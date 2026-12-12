import assert from 'node:assert/strict';
import test from 'node:test';
import { bookingActions, openings, requestActions, requestsAt } from './agenda-actions.ts';
import type { Booking, Court, Inquiry } from './client.ts';

const day = '2026-12-13';
const booking: Booking = {
  id:'one', courtId:'A', start:'10:00', end:'11:00', status:'confirmed', name:'Alba', channel:'desk',
  contact:'', notes:'', price:10000, minutes:60, originalMinutes:60, actualStart:null, actualEnd:null,
  account:null, seriesId:null, incident:false, version:1,
};
const inquiry: Inquiry = {
  id:'req', courtId:'A', date:day, start:'09:30', minutes:60, status:'pending', name:'Sol',
  contact:'', deposit:0, version:1, createdAt:'2026-12-12T08:00:00Z', occupied:false,
};

function options(values: Partial<Booking>, now = '09:00', owner = false) {
  return bookingActions({...booking,...values},owner,day,day,now,'22:00',[]);
}

test('solo sugiere turnos vigentes que caben antes de otra reserva y del cierre', () => {
  const court: Court = {id:'A', name:'A', venueId:'V', open:'09:00', close:'12:00', step:30,
    rate:10000, deposit:0, unit:30, tolerance:0, version:1};
  const slots = (date: string, now='09:30') => openings([court],[booking],date,day,now,2)
    .map(s => [s.start,s.duration]);
  assert.deepEqual(slots('2026-12-12'),[]);
  assert.deepEqual(slots(day),[['09:30',30],['11:00',60],['11:30',30]]);
  assert.deepEqual(slots(day,'11:59'),[['11:30',30]]);
  assert.deepEqual(slots(day,'12:00'),[]);
  assert.deepEqual(slots('2026-12-14','12:00')[0],['09:00',60]);
  assert.deepEqual(slots('2026-12-15'),[]);
  assert.equal(openings([court,{...court,id:'B',step:60}],[booking],day,day,'10:00',2)[0]?.court.id,'B');
});

test('las acciones corresponden al estado, al rol y a la hora de la sede', () => {
  assert.ok(options({}).edit && options({}).cancel);
  assert.equal(options({}).start,false);
  const started = options({},'10:00');
  assert.ok(started.start && started.extend && !started.edit && !started.cancel);
  assert.equal(options({incident:true},'10:00').start,false);
  assert.equal(options({},'11:00').start,false);
  assert.equal(options({},'11:00',true).cancel,true);
  const late = options({status:'active'},'11:00');
  assert.ok(late.close && !late.extend && !late.cancel);
  assert.equal(options({status:'block'}).cancel,false);
  assert.equal(options({status:'block'},'09:00',true).cancel,true);
  const hold = options({status:'hold'},'09:00',true);
  assert.ok(!hold.cancel && !hold.bill && !hold.edit && !hold.start && !hold.extend);
  assert.equal(options({seriesId:'weekly'}).edit,false);
  assert.equal(options({minutes:70}).edit,false);
  const next = {...booking,id:'next',start:'11:00',end:'12:00'};
  assert.equal(bookingActions(booking,true,day,day,'09:00','22:00',[next]).extend,false);
  assert.equal(bookingActions(booking,true,day,day,'09:00','22:00',[{...next,start:'11:20'}]).extensionLimit,20);
  assert.equal(bookingActions({...booking,end:'21:53'},true,day,day,'09:00','22:00',[]).extensionLimit,7);
});

test('el cobro depende del saldo y cancelar con anticipo requiere propietario', () => {
  const account = {paid:3000, total:10000, balance:7000, extra:0, payments:[], refundDue:0};
  assert.equal(options({account}).edit,false);
  assert.equal(options({account}).cancel,false);
  assert.equal(options({account},'09:00',true).cancel,true);
  const closed = options({account,status:'closed'});
  assert.ok(closed.payment && closed.bill && !closed.extend && !closed.cancel);
  assert.equal(options({account:{...account,balance:0}}).payment,false);
});

test('la agenda conserva el orden y filtra solicitudes por fecha, cancha e inicio dentro del intervalo', () => {
  const waiting: Inquiry = {...inquiry,status:'waiting',start:'10:30'};
  const second = {...waiting,id:'second'};
  const items = [inquiry,waiting,{...waiting,courtId:'B'},{...waiting,date:'2026-12-14'},second,{...waiting,start:'11:00'}];
  assert.deepEqual(requestsAt(items,day,'A','10:00','11:00'),[waiting,second]);
  assert.deepEqual(requestsAt(items,day,'A','09:30'),[inquiry]);
  assert.deepEqual(requestActions({...inquiry,occupied:true}),{approve:false,requestDeposit:false});
  assert.deepEqual(requestActions(waiting),{approve:true,requestDeposit:false});
  assert.deepEqual(requestActions(inquiry),{approve:true,requestDeposit:true});
  assert.equal(requestActions({...inquiry,status:'deposit'}).requestDeposit,false);
});
