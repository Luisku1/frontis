import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { quote } from './money.ts';
import { type Court, type Venue, api, Conflict, dateIn, dayLabel, hourIn, minutes, pesos, shiftDay, time } from './client.ts';
import { Brand, CourtLines, DateFilter, Dialog, ErrorBox, Field, Form, Icon, Select, ThemePicker } from './ui.tsx';

type Availability = {
  name: string; venues: Venue[]; courts: Court[]; busy: {courtId: string; start: string; end: string; disabled: boolean}[]; horizon: number;
};

function PublicBar() {
  return <header className="topbar"><div className="spread shell">
    <Brand/><CourtLines/><div className="row top-actions"><a href="/">Acceso de personal</a><ThemePicker/></div>
  </div></header>;
}

type Choice = { start: string; duration: number; court: Court; wait: boolean; disabled: boolean };
export function Public({ slug }: {slug: string}) {
  const dateId = useId();
  const [venueId, setVenue] = useState('');
  const [courtId, setCourt] = useState('');
  const [date, setDate] = useState(() => dateIn('America/Mexico_City'));
  const [length, setLength] = useState(60);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [draft, setDraft] = useState<{name: string; contact: string} | null>(null);
  const endpoint = `public/${encodeURIComponent(slug)}`;
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['public', slug, date],
    queryFn: () => api<Availability>(`${endpoint}?date=${encodeURIComponent(date)}`),
  });
  const venue = data?.venues.find(v => v.id === venueId) ?? data?.venues[0];
  const courts = data?.courts.filter(c => c.venueId === venue?.id) ?? [];
  const court = courts.find(c => c.id === courtId) ?? courts[0];
  const today = dateIn(venue?.zone ?? 'America/Mexico_City');
  const now = hourIn(venue?.zone ?? 'America/Mexico_City');
  const durations: number[] = [];
  const choices: Choice[] = [];
  if (court && data) {
    const opening = minutes(court.open);
    const closing = minutes(court.close);
    for (let d = court.step; d <= closing - opening; d += court.step) durations.push(d);
    const duration = durations.includes(length) ? length : court.step;
    for (let t = opening; t + duration <= closing; t += court.step) {
      const start = time(t);
      if (date < today || (date === today && start <= now)) continue;
      const busy = data.busy.filter(b => b.courtId === court.id && start < b.end && time(t + duration) > b.start);
      choices.push({start, court, duration, wait: busy.length > 0, disabled: busy.some(b => b.disabled)});
    }
  }
  return <>
    <PublicBar/>
    <main className="shell public">
      <div className="heading">
        <small className="eyebrow">{data?.name}</small>
        <h1>Reserva tu cancha</h1>
      </div>
      <div className="panel">
        <div className="pair">
          <label htmlFor={dateId}>Fecha
            <DateFilter id={dateId} value={date} commit={setDate} min={today}
              max={data ? shiftDay(today, data.horizon - 1) : undefined}/>
          </label>
          <Select label="Sede" value={venue?.id ?? ''} name="venue" onChange={e => {
            setVenue(e.target.value);
            setCourt('');
          }}>
            {data?.venues.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
          </Select>
        </div>
        <div className="pair">
          <Select label="Cancha" value={court?.id ?? ''} name="court" onChange={e => setCourt(e.target.value)}>
            {courts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select label="Duración" value={durations.includes(length) ? length : court?.step} name="duration"
            onChange={e => setLength(Number(e.target.value))}>
            {durations.map(d => <option key={d} value={d}>{d} min</option>)}
          </Select>
        </div>
        {court && <p>{pesos(court.rate)} MXN / hora · {court.deposit > 0 ? `Anticipo ${pesos(court.deposit)}` : 'Sin anticipo obligatorio'}</p>}
      </div>
      {error && <><ErrorBox error={error}/><button type="button" onClick={() => refetch()}>Reintentar</button></>}
      {isFetching && <p role="status">Consultando horarios…</p>}
      {draft && !choice && <p role="alert" className="notice">
        La disponibilidad cambió. Tu solicitud no se registró. Elige otro horario o revisa la lista de espera.
      </p>}
      {!error && data && <>
        <div className="spread heading">
          <h2>Horarios</h2><small>Hora local · {venue?.zone}</small>
        </div>
        {choices.length ? <div className="options">
          {choices.map(c => <button type="button" key={c.start} disabled={c.disabled || isFetching} className={c.disabled ? 'block' : c.wait ? 'wait' : ''}
            onClick={() => setChoice(c)}>
            {c.start}<small>{c.disabled ? 'Inhabilitado' : c.wait ? 'Lista de espera' : 'Solicitar'}</small>
          </button>)}
        </div> : <p className="empty">No hay horarios para esta selección. Prueba otra fecha o duración.</p>}
      </>}
      {choice && <Dialog title={choice.wait ? 'Lista de espera' : 'Solicitar reserva'} close={() => {setChoice(null); setDraft(null);}}>
        <h2>{choice.court.name} · {choice.start} · {choice.duration} min</h2>
        <p>{dayLabel(date)} · {venue?.name}</p>
        <p>Renta estimada {pesos(quote(choice.court.rate, choice.duration))} MXN · Anticipo {pesos(
          Math.min(choice.court.deposit, quote(choice.court.rate, choice.duration)))}</p>
        {!choice.wait && choice.court.deposit > 0 && <p>El pago en línea no está disponible. Acuerda el anticipo con recepción.</p>}
        <p>{choice.wait ? 'El horario está ocupado. Te podrán contactar si se libera, sin garantía de reserva.' :
          'Tu solicitud quedará pendiente de confirmación por el negocio. Enviarla no aparta la cancha.'}</p>
        <Form submit={choice.wait ? 'Unirme a la espera' : 'Enviar solicitud'} save={async (get, key) => {
          const person = {name: get('name'), contact: get('contact')};
          try {
            const result = await api<{ token: string }>(endpoint, {
              action: choice.wait ? 'wait' : 'request', courtId: choice.court.id, date, start: choice.start,
              minutes: choice.duration, version: choice.court.version, ...person,
            }, key);
            location.assign(`/seguimiento#${result.token}`);
          } catch (error) {
            if (!(error instanceof Conflict)) throw error;
            setDraft(person);
            setChoice(null);
            await refetch();
          }
        }}>
          <Field label="Nombre del responsable" name="name" maxLength={80} autoComplete="name" defaultValue={draft?.name}/>
          <Field label="Teléfono de contacto" type="tel" name="contact" maxLength={120} autoComplete="tel" defaultValue={draft?.contact}/>
        </Form>
      </Dialog>}
    </main>
  </>;
}

const trackLabels = {
  cancelled: 'Reserva cancelada',
  approved: 'Reserva confirmada', rejected: 'Solicitud rechazada', expired: 'Solicitud vencida',
  pending: 'Pendiente de confirmación', waiting: 'En lista de espera', deposit: 'Anticipo solicitado',
};
type Ticket = { status: keyof typeof trackLabels; date: string; start: string; minutes: number; court: string; deposit: number };
export function Tracking({ token }: {token: string}) {
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ['tracking'], queryFn: () => api<Ticket>('track', {token}), enabled: !!token,
  });
  return <>
    <PublicBar/>
    <main className="shell public">
      <h1 className="heading">Seguimiento</h1>
      {!token && <p className="error">Abre el enlace completo de tu solicitud.</p>}
      <ErrorBox error={error}/>
      {data && !error && <section className="panel">
        <h2>{trackLabels[data.status]}</h2>
        <p>{data.court} · {data.start} · {data.minutes} min</p>
        <p>{dayLabel(data.date)}</p>
        {data.status === 'deposit' && <p>Anticipo solicitado de {pesos(data.deposit)} MXN. El pago en línea no está disponible.
          Acuerda el anticipo con recepción.</p>}
        {['pending','waiting','deposit'].includes(data.status) && <p>El horario aún no está confirmado.</p>}
        <p>Conserva este enlace privado para consultar cambios. No lo compartas.</p>
        <Field label="Enlace de seguimiento" name="tracking" readOnly value={location.href} onFocus={e => e.target.select()}/>
      </section>}
      {token && <button type="button" disabled={isFetching} onClick={() => refetch()}>
        <Icon name="refresh"/>{isFetching ? 'Consultando…' : 'Actualizar estado'}
      </button>}
    </main>
  </>;
}
