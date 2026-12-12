import { useState } from 'react';
import { type Series, type Workspace, dayLabel } from './client.ts';
import { Dialog, Field, Form } from './ui.tsx';

export function SeriesList({space}: {space: Workspace}) {
  const [selected, select] = useState<Series | null>(null);
  const courts = space.data.courts.filter(c => c.venueId === space.venue?.id);
  const rows = space.data.series.filter(s => courts.some(c => c.id === s.courtId));
  return <>
    <div className="heading">
      <h1>Series semanales</h1>
      <p className="muted">{space.venue?.name} · Hora local · Pago por visita</p>
    </div>
    <p className="notice">Para crear una serie, marca «Repetir cada semana» al reservar en la agenda.
      Para omitir una sola visita, cancela esa fecha en la agenda.</p>
    {!rows.length && <p className="empty">Todavía no hay series en esta sede.</p>}
    {rows.map(s => <section key={s.id} className="panel">
      <div className="spread">
        <div><h2>{s.name}</h2><small>{courts.find(c => c.id === s.courtId)?.name}</small></div>
        <div>{s.start} · {s.minutes} min<small>Desde el {dayLabel(s.date)}</small></div>
        <span className={s.active ? 'badge' : 'badge closed'}>{s.active ? 'Activa' : 'Cancelada'}</span>
        {s.active && <button type="button" className="danger-link" onClick={() => select(s)}>Cancelar serie</button>}
      </div>
      <p className="muted">Fechas omitidas · {s.omissions.join(', ') || 'Ninguna'}</p>
    </section>)}
    {selected && <Dialog title="Cancelar serie" close={() => select(null)}>
      <p>{selected.name} · {selected.start} · {selected.minutes} min</p>
      <p>Se cancelarán las próximas visitas sin pagos. Se conservan el historial y las reservas con cobros.</p>
      <Form danger submit="Confirmar cancelación de serie" save={async (get,key) => {
        await space.command(key,'cancelSeries',{id:selected.id,reason:get('reason')},'Serie cancelada.');
        select(null);
      }}>
        <Field name="reason" label="Motivo de cancelación" maxLength={200}/>
      </Form>
    </Dialog>}
  </>;
}

export function Weekly({dates,conflicts,waiver}: {dates:string[]; conflicts:string[]; waiver:boolean}) {
  return <fieldset className="weekly">
    <legend>Serie sin fecha de fin</legend>
    <p>Pago por visita. Marca solo las fechas que deseas omitir dentro del horizonte actual.</p>
    {waiver && <Field name="reason" label="Motivo para omitir el anticipo en la serie" maxLength={200}/>}
    {dates.map(date => <label key={date} className={conflicts.includes(date) ? 'check conflict' : 'check'}>
      <input type="checkbox" name={`skip-${date}`}/>Omitir {date}
      {conflicts.includes(date) && <span>· Conflicto</span>}
    </label>)}
  </fieldset>;
}
