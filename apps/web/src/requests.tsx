import { useState } from 'react';
import { type Inquiry, type Workspace, cents, pesos } from './client.ts';
import { Dialog, Field, Form } from './ui.tsx';

const labels = { pending: 'Pendiente', waiting: 'Lista de espera', deposit: 'Anticipo solicitado' };

export function Requests({space}: {space: Workspace}) {
  const [item, choose] = useState<Inquiry | null>(null);
  const [action, setAction] = useState('');
  const {data, venue, command, membership} = space;
  const courts = data.courts.filter(c => c.venueId === venue?.id);
  const requests = data.requests.filter(r => courts.some(c => c.id === r.courtId));
  const exempt = item && item.deposit > 0;
  const close = () => { choose(null); setAction(''); };
  return <>
    <div className="heading">
      <h1>Solicitudes</h1>
      <p className="muted">{venue?.name} · Todas las fechas en orden de llegada</p>
    </div>
    {requests.length === 0 ? <p className="empty">No hay solicitudes por atender.</p> :
      <ol className="inbox">{requests.map(r => <li className="panel" key={r.id}>
        <div className="spread">
          <div><strong>{r.name}</strong><small>Recibida {new Date(r.createdAt).toLocaleString('es-MX', {timeZone:venue?.zone})}</small></div>
          <div>{courts.find(c => c.id === r.courtId)?.name}<small>{r.date} · {r.start} · {r.minutes} min</small></div>
          <span className="badge hold">{labels[r.status]}</span>
          <button type="button" onClick={() => choose(r)}>Ver solicitud</button>
        </div>
      </li>)}</ol>}
    {item && <Dialog title={item.name} close={close}>
      <p>{courts.find(c => c.id === item.courtId)?.name} · {item.date} · {item.start} · {item.minutes} min</p>
      <p>Contacto · {/^[0-9+() -]+$/.test(item.contact) ? <a href={`tel:${item.contact.replace(/[^+0-9]/g,'')}`}>{item.contact}</a> : item.contact}</p>
      <p>{labels[item.status]} · Anticipo {pesos(item.deposit)} MXN</p>
      <div className="row">
        {(!exempt || membership.role === 'owner') &&
          <button type="button" onClick={() => setAction('approve')}>Aprobar</button>}
        {item.status !== 'deposit' && <button type="button" onClick={() => setAction('requestDeposit')}>Pedir anticipo</button>}
        <button type="button" className="danger-link" onClick={() => setAction('reject')}>Rechazar</button>
      </div>
      {action && <Form key={action} danger={action === 'reject'}
        submit={action === 'approve' ? 'Confirmar aprobación' : action === 'reject' ? 'Confirmar rechazo' : 'Solicitar anticipo'}
        save={async (get, key) => {
          await command(key, action, {
            id: item.id, version: item.version, reason: get('reason') || undefined,
            amount: action === 'requestDeposit' ? cents(get('amount')) : undefined,
          }, action === 'approve' ? 'Reserva confirmada.' : action === 'reject' ? 'Solicitud rechazada.' : 'Anticipo solicitado. Contacta al responsable.');
          close();
        }}>
        {action === 'requestDeposit' && <Field name="amount" label="Anticipo (MXN)" type="number" min=".01" step=".01"
          inputMode="decimal" defaultValue={item.deposit ? (item.deposit / 100).toFixed(2) : undefined}/>}
        {action === 'approve' && exempt && <Field label="Motivo para omitir anticipo" name="reason" maxLength={200}/>}
        {action === 'reject' && <Field label="Motivo del rechazo" name="reason" maxLength={200}/>}
      </Form>}
    </Dialog>}
  </>;
}
