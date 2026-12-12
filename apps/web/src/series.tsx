import { useState } from 'react';
import type { Series, Workspace } from './client.ts';
import { Dialog, Field, Form, Icon } from './ui.tsx';

// Son fechas locales de la sede. Evita que la zona del dispositivo cambie el día.
const weekday = new Intl.DateTimeFormat('es-MX', {weekday:'long', timeZone:'UTC'});
const shortDate = new Intl.DateTimeFormat('es-MX', {dateStyle:'medium', timeZone:'UTC'});
const dateText = (date: string) => shortDate.format(new Date(date));

export function SeriesList({space, goToAgenda}: {space: Workspace; goToAgenda: () => void}) {
  const [selected, select] = useState<Series | null>(null);
  const courts = space.data.courts.filter(c => c.venueId === space.venue?.id);
  const rows = space.data.series.filter(s => courts.some(c => c.id === s.courtId));
  return <>
    <div className="heading">
      <h1>Horarios fijos</h1>
      <p className="muted">{space.venue?.name} · Repetición semanal · Pago por visita</p>
    </div>
    <div className="schedule-help">
      <Icon name="repeat"/>
      <div>
        {!rows.length && <h2>Todavía no hay horarios fijos en esta sede.</h2>}
        <p>Para crear un horario fijo, elige «Repetir cada semana» al reservar en la agenda.
          {rows.length > 0 && ' Para omitir una visita, cancela solo esa fecha en la agenda.'}</p>
      </div>
      <button type="button" onClick={goToAgenda}>Ir a la agenda<Icon name="right"/></button>
    </div>
    {rows.map(s => <section key={s.id} className="panel schedule">
      <div className="schedule-details">
        <div><h2>{s.name}</h2><small>{courts.find(c => c.id === s.courtId)?.name}</small></div>
        <div>
          <strong>Cada {weekday.format(new Date(s.date))} a las {s.start}</strong>
          <small>{s.minutes} min · Desde el {dateText(s.date)}</small>
        </div>
        <span className={s.active ? 'badge' : 'badge closed'}>{s.active ? 'Activo' : 'Cancelado'}</span>
        {s.active && <button type="button" className="danger-link" onClick={() => select(s)}>Cancelar horario fijo</button>}
      </div>
      <p className="muted">Fechas omitidas · {s.omissions.map(dateText).join(', ') || 'Ninguna'}</p>
    </section>)}
    {selected && <Dialog title="Cancelar horario fijo" close={() => select(null)}>
      <p>{selected.name} · {selected.start} · {selected.minutes} min</p>
      <p>Se cancelarán las próximas visitas sin pagos. Se conservan el historial y las reservas con cobros.</p>
      <Form danger submit="Confirmar cancelación del horario fijo" save={async (get,key) => {
        await space.command(key,'cancelSeries',{id:selected.id,reason:get('reason')},'Horario fijo cancelado.');
        select(null);
      }}>
        <Field name="reason" label="Motivo de cancelación" maxLength={200}/>
      </Form>
    </Dialog>}
  </>;
}

export function Weekly({dates,conflicts,waiver}: {dates:string[]; conflicts:string[]; waiver:boolean}) {
  return <fieldset className="weekly">
    <legend>Horario fijo sin fecha de fin</legend>
    <p>Se paga por visita. Marca solo las fechas que quieras omitir.</p>
    {waiver && <Field name="reason" label="Motivo para omitir el anticipo en el horario fijo" maxLength={200}/>}
    {dates.map(date => <label key={date} className={conflicts.includes(date) ? 'check conflict' : 'check'}>
      <input type="checkbox" name={`skip-${date}`}/>Omitir {dateText(date)}
      {conflicts.includes(date) && <span>· Conflicto</span>}
    </label>)}
  </fieldset>;
}
