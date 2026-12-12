import { useState } from 'react';
import { decimal } from './money.ts';
import { Advance, advance } from './account.tsx';
import { type Inquiry, type Workspace, cents, pesos } from './client.ts';
import { Dialog, Field, Form } from './ui.tsx';
import { type Decision, inquiryLabels, requestActions } from './agenda-actions.ts';

export function Requests({space}: {space: Workspace}) {
  const [item, choose] = useState<Inquiry | null>(null);
  const {data, venue} = space;
  const courts = data.courts.filter(c => c.venueId === venue?.id);
  const requests = data.requests.filter(r => courts.some(c => c.id === r.courtId));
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
          <span className="badge hold">{inquiryLabels[r.status]}</span>
          <button type="button" onClick={() => choose(r)}>Ver solicitud</button>
        </div>
      </li>)}</ol>}
    {item && <RequestDialog space={space} item={item} close={() => choose(null)}/>}
  </>;
}

export function RequestDialog({space, item, initialAction, close}: {
  space: Workspace; item: Inquiry; initialAction?: Decision; close: () => void;
}) {
  const [action, setAction] = useState(initialAction);
  const {data, command, membership} = space;
  const latest = data.requests.find(r => r.id === item.id);
  if (!latest || latest.version !== item.version) return <Dialog title={item.name} close={close}>
    <p role="alert">La solicitud cambió o ya se atendió. Revisa la bandeja antes de continuar.</p>
  </Dialog>;
  const options = requestActions(latest);
  return <Dialog title={item.name} close={close}>
      <p>{data.courts.find(c => c.id === item.courtId)?.name} · {item.date} · {item.start} · {item.minutes} min</p>
      <p>Contacto · {/^[0-9+() -]+$/.test(item.contact) ? <a href={`tel:${item.contact.replace(/[^+0-9]/g,'')}`}>{item.contact}</a> : item.contact}</p>
      <p>{inquiryLabels[item.status]} · Anticipo {pesos(item.deposit)} MXN</p>
      {!options.approve && <p className="muted">El horario está ocupado. Podrás aprobar la solicitud si se libera.</p>}
      <div className="row">
        {options.approve && <button type="button" aria-pressed={action === 'approve'} onClick={() => setAction('approve')}>Aprobar</button>}
        {options.requestDeposit && <button type="button" aria-pressed={action === 'requestDeposit'} onClick={() => setAction('requestDeposit')}>Pedir anticipo</button>}
        <button type="button" className="danger-link" aria-pressed={action === 'reject'} onClick={() => setAction('reject')}>Rechazar</button>
      </div>
      {action && (action === 'reject' || options[action]) && <Form key={action} danger={action === 'reject'}
        submit={action === 'approve' ? 'Confirmar aprobación' : action === 'reject' ? 'Confirmar rechazo' : 'Solicitar anticipo'}
        save={async (get, key) => {
          await command(key, action, {
            id: item.id, version: item.version, reason: get('reason') || undefined,
            ...(action === 'approve' && advance(get)),
            amount: action === 'requestDeposit' ? cents(get('amount')) : undefined,
          }, action === 'approve' ? 'Reserva confirmada.' : action === 'reject' ? 'Solicitud rechazada.' : 'Anticipo solicitado. Contacta al responsable.');
          close();
        }}>
        {action === 'requestDeposit' && <>
          <Field name="amount" label="Anticipo (MXN)" type="number" step=".01"
            min={membership.role === 'owner' ? '0.01' : decimal(Math.max(item.deposit,1))}
            inputMode="decimal" defaultValue={item.deposit ? decimal(item.deposit) : undefined}/>
          {membership.role === 'owner' && item.deposit > 0 &&
            <Field name="reason" label="Motivo si reduces el anticipo" required={false} maxLength={200}/>}
        </>}
        {action === 'approve' && <Advance owner={membership.role === 'owner'} required={item.deposit}/>}
        {action === 'reject' && <Field label="Motivo del rechazo" name="reason" maxLength={200}/>}
      </Form>}
    </Dialog>;
}
