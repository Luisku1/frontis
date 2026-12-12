import { useState } from 'react';
import type { Account, Booking, Movement, Refund, Workspace } from './client.ts';
import { cents, decimal, pesos, splitCents } from './money.ts';
import { Dialog, Field, Form, Select, type Values } from './ui.tsx';

const methods: Record<string,string> = { cash: 'Efectivo', transfer: 'Transferencia', terminal: 'Terminal' };
const kinds = {
  payment: 'Cobro manual', deposit: 'Anticipo manual', refund: 'Devolución',
  reversal: 'Corrección', online: 'Mercado Pago verificado',
};

function PaymentFields({ initial, max, min = 1 }: { initial: number; max?: number; min?: number }) {
  const [method, setMethod] = useState('cash');
  return <>
    <div className="pair">
      <Field label="Importe (MXN)" name="amount" type="number" inputMode="decimal" min={decimal(min)}
        step="0.01" max={max ? decimal(max) : undefined} defaultValue={initial ? decimal(initial) : undefined}/>
      <Select label="Método" name="method" value={method} onChange={e => setMethod(e.target.value)}>
        {Object.entries(methods).map(([key,label]) => <option value={key} key={key}>{label}</option>)}
      </Select>
    </div>
    <Field label={method === 'cash' ? 'Referencia (opcional)' : 'Referencia externa'} name="reference"
      maxLength={120} required={method !== 'cash'} autoComplete="off"/>
    <label className="check"><input type="checkbox" name="received" required/>Verifiqué la recepción del dinero</label>
  </>;
}

export function Advance({ required, owner }: { required: number; owner: boolean }) {
  const [collect, setCollect] = useState(required > 0);
  return <>
    <Select name="collect" label={required ? `Anticipo requerido de ${pesos(required)}` : 'Cobro'}
      value={collect ? 'yes' : 'no'} onChange={e => setCollect(e.target.value === 'yes')}>
      {(!required || owner) && <option value="no">{required ? 'Omitir con autorización' : 'Cobrar después'}</option>}
      <option value="yes">Registrar anticipo recibido</option>
    </Select>
    {collect ? <PaymentFields initial={required} min={Math.max(1, required)}/> : required > 0 &&
      <Field name="reason" label="Motivo para omitir anticipo" maxLength={200}/>}
  </>;
}

export function advance(get: Values) {
  return get('collect') === 'yes'
    ? { advance: cents(get('amount')), method: get('method'), reference: get('reference') }
    : { reason: get('reason') || undefined };
}

function Calculator({ account }: {account: Account}) {
  const [people, setPeople] = useState('2');
  const [base, setBase] = useState('total');
  const n = Number(people);
  const amount = base === 'total' ? account.total : account.balance;
  const groups = Number.isSafeInteger(n) && n > 0 ? splitCents(amount, n) : [];
  return <details className="calculator">
    <summary>Calculadora para el grupo</summary>
    <div className="pair">
      <Select label="Dividir" name="base" value={base} onChange={e => setBase(e.target.value)}>
        <option value="total">Total</option><option value="balance">Saldo</option>
      </Select>
      <Field label="Jugadores" name="players" inputMode="numeric" type="number" min="1" step="1"
        value={people} onChange={e => setPeople(e.target.value)}/>
    </div>
    <div className="shares" aria-live="polite">
      {groups.length ? groups.map(g => <p key={g.amount}>
        {g.count} {g.count === 1 ? 'persona' : 'personas'} × <strong>{pesos(g.amount)}</strong>
      </p>) : <p>Escribe un número entero mayor que cero.</p>}
    </div>
    <small>Estimación informativa. El pago sigue a cargo del responsable.</small>
  </details>;
}

export function Bill({ booking, account, space, close, payment = false }: {
  booking: Booking; account: Account; space: Workspace; close: () => void; payment?: boolean;
}) {
  const [mode, setMode] = useState<'payment' | Movement | null>(payment ? 'payment' : null);
  const { id, version } = booking;
  const owner = space.membership.role === 'owner';
  if (mode === 'payment') return <Dialog key="payment" title="Registrar cobro" close={close}>
    <p>{booking.name} · Pendiente {pesos(account.balance)} MXN</p>
    <Form submit="Guardar cobro" save={async (get, key) => {
      await space.command(key,'payment',{id, version, kind: get('kind'), amount: cents(get('amount')),
        method: get('method'), reference: get('reference')},'Cobro registrado.');
      close();
    }}>
      <Select label="Concepto" name="kind">
        <option value="payment">Pago</option><option value="deposit">Anticipo</option>
      </Select>
      <PaymentFields initial={account.balance} max={account.balance}/>
    </Form>
  </Dialog>;
  if (mode) return <Dialog key="reverse" title="Corregir cobro" close={close}>
    <p>{booking.name} · {pesos(mode.amount)} MXN · {methods[mode.method]} {mode.reference}</p>
    <p>Se descontará este cobro del importe pagado. El movimiento original se conservará. Este registro no devuelve dinero.</p>
    <Form danger submit="Confirmar corrección" save={async (get, key) => {
      await space.command(key,'reverse',{id, version, paymentId: mode.id, reason: get('reason')},'Corrección registrada.');
      close();
    }}>
      <Field label="Motivo de la corrección" name="reason" maxLength={200}/>
    </Form>
  </Dialog>;
  return <Dialog key="bill" title="Cuenta" close={close}>
    <p>Responsable · <strong>{booking.name}</strong></p>
    <dl className="totals">
      <div><dt>Renta · {booking.originalMinutes} min</dt><dd>{pesos(booking.price)}</dd></div>
      <div><dt>Extensión · {booking.minutes - booking.originalMinutes} min</dt><dd>{pesos(account.extra)}</dd></div>
      <div><dt>Total</dt><dd>{pesos(account.total)}</dd></div>
      <div><dt>Pagado</dt><dd>{pesos(account.paid)}</dd></div>
      <div><dt>Saldo</dt><dd>{pesos(account.balance)} MXN</dd></div>
    </dl>
    {account.balance > 0 && <button type="button" className="primary" onClick={() => setMode('payment')}>Registrar cobro</button>}
    <Calculator account={account}/>
    <h2>Movimientos</h2>
    {account.payments.length === 0 && <p className="muted">Sin cobros registrados.</p>}
    {account.payments.map(p => <div key={p.id} className="item">
      <div className="spread"><strong>{kinds[p.kind]}</strong>{pesos(p.amount)}</div>
      <small>{new Date(p.createdAt).toLocaleString('es-MX', {timeZone:space.venue?.zone})} {methods[p.method]} {p.reference}</small>
      {owner && ['deposit','payment'].includes(p.kind) && !account.payments.some(m => m.reverses === p.id) &&
        <button className="link" type="button" onClick={() => setMode(p)}>Corregir cobro</button>}
    </div>)}
  </Dialog>;
}

export function Reviews({space}: {space: Workspace}) {
  return <>
    <div className="heading"><h1>Pagos por revisar</h1>
      <p className="muted">{space.membership.name} · Mercado Pago</p>
    </div>
    <p className="notice">El pago en línea está desactivado. Resuelve cada caso con el proveedor antes de registrar una devolución.</p>
    {!space.data.reviews.length && <p className="empty">Sin pagos por revisar.</p>}
    {space.data.reviews.map(item => <div key={item.paymentId} className="panel">
      <div className="spread"><h2>{pesos(item.cents)} MXN</h2><span className="badge hold">Pendiente de resolución</span></div>
      <p>{item.reason}</p>
      <small>Referencia · {item.reference}</small>
      <small>Pago · {item.paymentId}</small>
    </div>)}
  </>;
}

export function Refunds({space}: {space: Workspace}) {
  const [selected, setSelected] = useState<Refund | null>(null);
  const courts = space.data.courts.filter(c => c.venueId === space.venue?.id);
  const rows = space.data.refunds.filter(r => courts.some(c => c.id === r.courtId));
  return <>
    <div className="heading"><h1>Devoluciones pendientes</h1>
      <p className="muted">{space.venue?.name} · Reservas canceladas de todas las fechas</p>
    </div>
    {!rows.length && <p className="empty">No hay devoluciones pendientes.</p>}
    {rows.map(r => <div key={r.id} className="spread panel">
      <div><strong>{r.name}</strong><small>{courts.find(c => c.id === r.courtId)?.name} · {r.id}</small></div>
      <strong>{pesos(r.amount)} MXN</strong>
      <button type="button" onClick={() => setSelected(r)}>Registrar devolución</button>
    </div>)}
    {selected && <Dialog title="Registrar devolución" close={() => setSelected(null)}>
      <p>{selected.name} · {pesos(selected.amount)} MXN</p>
      <p>Registra únicamente el dinero ya devuelto al cliente por fuera de Frontis.</p>
      <Form submit="Confirmar devolución manual" save={async (get, key) => {
        await space.command(key,'refund',{id:selected.id,version:selected.version,
          reason:get('reason'),reference:get('reference')},'Devolución manual registrada.');
        setSelected(null);
      }}>
        <Field name="reference" label="Referencia de devolución" maxLength={120}/>
        <Field name="reason" label="Motivo" maxLength={200}/>
        <label className="check"><input type="checkbox" required name="returned"/>Verifiqué la devolución completa</label>
      </Form>
    </Dialog>}
  </>;
}
