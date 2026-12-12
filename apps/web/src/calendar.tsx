import { useEffect, useState } from 'react';
import { Advance, advance, Bill } from './account.tsx';
import { Weekly } from './series.tsx';
import { SeriesConflict } from './client.ts';
import { quote } from './money.ts';
import { type Booking, type Court, type Workspace, dateIn, hourIn, dayLabel, pesos, shiftDay, time, minutes } from './client.ts';
import { Dialog, Field, Form, Icon, Select } from './ui.tsx';

const labels = { confirmed: 'Confirmada', active: 'En uso', closed: 'Finalizada', block: 'Inhabilitado', hold: 'En pago' };
const channels: Record<string,string> = { desk: 'Mostrador', phone: 'Teléfono', whatsapp: 'WhatsApp' };
type Slot = { court: Court; start: string; booking?: Booking; block?: boolean };

function DayTable({ courts, bookings, open }: { courts: Court[]; bookings: Booking[]; open: (slot: Slot) => void }) {
  const boundaries = new Set<number>();
  for (const c of courts) {
    for (let t = minutes(c.open); t <= minutes(c.close); t += c.step) boundaries.add(t);
  }
  for (const b of bookings.filter(b => courts.some(c => c.id === b.courtId))) {
    boundaries.add(minutes(b.start));
    boundaries.add(minutes(b.end));
  }
  const rows = [...boundaries].sort((a,b) => a-b).slice(0,-1);
  return <section className="grid-wrap" aria-label="Agenda por cancha">
    <table>
      <thead><tr><th scope="col">Hora</th>
        {courts.map(c => <th key={c.id} scope="col">{c.name}<small>{pesos(c.rate)} / h</small></th>)}
      </tr></thead>
      <tbody>{rows.map(minute => <tr key={minute}>
        <th scope="row">{time(minute)}</th>
        {courts.map(court => {
          const start = time(minute);
          const booking = bookings.find(b => b.courtId === court.id && b.start <= start && start < b.end);
          if (booking && booking.start < start) return null;
          if (!booking && (start < court.open || start >= court.close || (minute - minutes(court.open)) % court.step !== 0)) {
            return <td key={court.id} className="shut"><span className="sr">Cerrado</span></td>;
          }
          const span = booking ? rows.filter(t => t >= minute && t < minutes(booking.end)).length : 1;
          return <td key={court.id} rowSpan={span}>
            {booking ? <button type="button" className={`slot ${booking.status}`} onClick={() => open({court, start, booking})}>
              <strong>{booking.name || labels[booking.status]}</strong>
              <small>{booking.start} – {booking.end} · {labels[booking.status]}</small>
              {booking.seriesId && <small>Serie semanal</small>}
              {booking.account && <small>{booking.account.balance ? `Saldo ${pesos(booking.account.balance)}` : 'Liquidada'}</small>}
              {booking.incident && <small>Verificar entrega</small>}
            </button> : <button type="button" className="available" aria-label={`Reservar ${court.name} a las ${start}`}
              onClick={() => open({court, start})}><Icon name="plus" /></button>}
          </td>;
        })}
      </tr>)}</tbody>
    </table>
  </section>;
}

export function Calendar({space, changeDay, filter, setFilter}: {
  space: Workspace; changeDay: (day: string) => void; filter: string; setFilter: (courtId:string) => void;
}) {
  const {data, venue, day} = space;
  const [slot, setSlot] = useState<Slot | null>(null);
  const courts = data.courts.filter(c => c.venueId === venue?.id);
  const visible = courts.filter(c => !filter || c.id === filter);
  const first = visible[0];
  const today = venue ? dateIn(venue.zone) : data.today;
  const total = data.bookings.filter(b => b.status !== 'block' && b.status !== 'hold' && visible.some(c => c.id === b.courtId)).length;
  return <>
    <div className="heading spread">
      <div>
        <h1>Agenda</h1><p className="muted">{dayLabel(day)} · {total} {total === 1 ? 'reserva' : 'reservas'}</p>
      </div>
      {first && <div className="row">
        {space.membership.role === 'owner' && <button type="button" onClick={() => setSlot({court:first,start:first.open,block:true})}>Bloquear horario</button>}
        <button type="button" className="primary" onClick={() => setSlot({court:first,start:first.open})}>
          <Icon name="plus"/>Nueva reserva
        </button>
      </div>}
    </div>
    {first ? <>
      <div className="spread tools">
        <div className="row">
          <button type="button" onClick={() => changeDay(today)}>Hoy</button>
          <button type="button" className="icon" aria-label="Día anterior" onClick={() => changeDay(shiftDay(day, -1))}><Icon name="left"/></button>
          <input type="date" aria-label="Día de agenda" value={day} onChange={e => { if (e.target.value) changeDay(e.target.value); }} />
          <button type="button" className="icon" aria-label="Día siguiente" onClick={() => changeDay(shiftDay(day, 1))}><Icon name="right"/></button>
        </div>
        <select aria-label="Filtrar cancha" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">Todas las canchas</option>
          {courts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <DayTable courts={visible} bookings={data.bookings} open={setSlot}/>
      <p className="muted">Hora local · {venue?.zone}</p>
    </> : <p className="empty">{space.membership.role === 'owner' ?
      'Agrega una sede y una cancha desde Configuración para comenzar.' : 'Esta sede no tiene canchas disponibles.'}</p>}
    {slot && <SlotDialog space={space} courts={courts} slot={slot} changeDay={changeDay} close={() => setSlot(null)} />}
  </>;
}

function SlotDialog({ space, courts, slot, changeDay, close }: {
  space: Workspace; courts: Court[]; slot: Slot; changeDay: (day: string) => void; close: () => void;
}) {
  const {booking, block} = slot;
  const {day, command} = space;
  const [mode, setMode] = useState(booking ? 'view' : 'new');
  const [court, setCourt] = useState(slot.court);
  const [duration, setDuration] = useState(booking?.minutes ?? 60);
  const [weekly, repeat] = useState(false);
  const [first, setFirst] = useState(day);
  const [conflicts, setConflicts] = useState<string[]>([]);
  const estimate = Number.isInteger(duration) && duration > 0 && duration <= 1440 ? quote(court.rate, duration) : 0;
  const owner = space.membership.role === 'owner';
  const zone = space.venue?.zone ?? 'America/Mexico_City';
  const [, tick] = useState(0);
  useEffect(() => {
    if (!booking) return;
    const timer = window.setInterval(() => tick(t => t + 1), 30000);
    return () => window.clearInterval(timer);
  }, [booking]);
  const today = dateIn(zone);
  const last = shiftDay(today, space.data.horizon - 1);
  const dates: string[] = [];
  if (weekly && first >= today && first <= last) {
    for (let date = first; date <= last; date = shiftDay(date, 7)) dates.push(date);
  }
  const now = hourIn(zone);
  const ended = booking && (day < today || (day === today && booking.end <= now));
  const canStart = booking && day === today && booking.start <= now && !ended;
  const extended = booking && booking.minutes > booking.originalMinutes;
  const paid = booking?.account?.paid ?? 0;
  if (booking?.account && mode === 'bill') return <Bill booking={booking} account={booking.account} space={space} close={close}/>;
  if (booking && mode === 'extend') return <Dialog title="Extender reserva" close={close}>
    <p>{court.name} · {booking.name} · {day}</p>
    <p>La extensión comenzará a las {booking.end}. Se cobrará según las condiciones acordadas al reservar.</p>
    <Form submit="Confirmar extensión" save={async (get,key) => {
      await command(key, 'extend', {id:booking.id,version:booking.version,minutes:Number(get('extra'))},
        'Extensión autorizada. La cuenta está actualizada.');
      close();
    }}>
      <Field label="Minutos adicionales" type="number" name="extra" min="1" step="1" defaultValue={30}/>
    </Form>
  </Dialog>;
  if (booking && mode === 'view') return <Dialog title={booking.name || labels[booking.status]} close={close}>
    <span className={`badge ${booking.status}`}>{labels[booking.status]}</span>
    {booking.seriesId && <small>Visita de serie semanal</small>}
    <h2>{court.name} · {booking.start} – {booking.end}</h2>
    <p>{dayLabel(day)}</p>
    {booking.account && <>
      {extended && <small>Fin original {time(minutes(booking.start) + booking.originalMinutes)} · {booking.minutes - booking.originalMinutes} min extra</small>}
      <div className="spread item">
        <div><strong>Saldo {pesos(booking.account.balance)} MXN</strong><small>Total {pesos(booking.account.total)} · Pagado {pesos(paid)}</small></div>
        <button type="button" onClick={() => setMode('bill')}>Ver cuenta</button>
      </div>
      <p>{booking.contact} · {channels[booking.channel] ?? 'Web'}</p>
    </>}
    {booking.actualStart && <small>Inicio real · {new Date(booking.actualStart).toLocaleString('es-MX', {timeZone:zone})}</small>}
    {booking.actualEnd && <small>Entrega · {new Date(booking.actualEnd).toLocaleString('es-MX', {timeZone:zone})}</small>}
    {booking.notes && <p className="muted">{booking.notes}</p>}
    {booking.incident && <p className="error">Entrega por verificar. La reserva sigue vigente.</p>}
    {ended && booking.status === 'active' && <p className="error">Horario vencido. Verifica la entrega física de la cancha.</p>}
    {booking.status === 'confirmed' && !canStart && <small>La visita solo puede iniciarse dentro del horario confirmado.</small>}
    {booking.status === 'confirmed' && canStart && !booking.incident && <Form submit="Iniciar visita" save={async (_, key) => {
      await command(key, 'start', {id: booking.id, version: booking.version}, 'Visita iniciada.');
      close();
    }}/>}
    {booking.status === 'active' && <Form submit="Cerrar visita" save={async (_, key) => {
      await command(key, 'close', {id: booking.id, version: booking.version}, 'Entrega registrada.');
      close();
    }}>
      <label className="check"><input type="checkbox" name="delivered" required/>Verifiqué la entrega de la cancha</label>
    </Form>}
    <div className="row">
      {['confirmed','active'].includes(booking.status) && !ended && !booking.incident &&
        <button type="button" onClick={() => setMode('extend')}>Extender reserva</button>}
      {booking.status === 'confirmed' && !extended && !booking.seriesId && !booking.account?.payments.length &&
        <button type="button" onClick={() => setMode('edit')}>Editar reserva</button>}
      {((booking.status === 'confirmed' && (!paid || owner)) || (booking.status === 'block' && owner)) && <button type="button" className="danger-link"
        onClick={() => setMode('cancel')}>{booking.status === 'block' ? 'Retirar bloqueo' : 'Cancelar reserva'}</button>}
    </div>
  </Dialog>;
  if (booking && mode === 'cancel') return <Dialog title={booking.status === 'block' ? 'Retirar bloqueo' : 'Cancelar reserva'} close={close}>
    <p>{court.name} · {day} · {booking.start} – {booking.end}</p>
    {booking.seriesId && <p>Se omitirá solo esta fecha. El resto de la serie continúa.</p>}
    {paid > 0 && <p className="error">Quedará una devolución pendiente de {pesos(paid)} MXN. Contacta al responsable para resolverla.</p>}
    <Form submit="Confirmar cancelación" danger save={async (get, key) => {
      await command(key, 'cancel', { id: booking.id, version: booking.version, reason: get('reason') }, 'Horario liberado.');
      close();
    }}>
      <Field label="Motivo" name="reason" maxLength={200}/>
    </Form>
  </Dialog>;
  return <Dialog title={booking ? 'Editar reserva' : block ? 'Bloquear horario' : 'Nueva reserva'} close={close}>
    <Form submit={booking ? 'Guardar cambios' : block ? 'Confirmar bloqueo' : weekly ? 'Crear serie semanal' : 'Confirmar reserva'} save={async (get, key) => {
      const when = { date: get('date'), start: get('start'), minutes: Number(get('minutes')) };
      const who = { name: get('name'), contact: get('contact'), channel: get('channel'), notes: get('notes') };
      if (booking) {
        await command(key, 'edit', { id: booking.id, version: booking.version, ...when, ...who }, 'Reserva actualizada.');
      } else if (block) {
        await command(key, 'block', { courtId: court.id, ...when, reason: get('reason') }, 'Horario bloqueado.');
      } else if (weekly) {
        const omit = dates.filter(date => get(`skip-${date}`));
        if (omit.length === dates.length) throw new Error('Conserva al menos una fecha dentro del horizonte.');
        try {
          await command(key,'series',{courtId:court.id,version:court.version,...when,...who,omit,
            reason:get('reason') || undefined},'Serie semanal creada.');
        } catch (error) {
          if (error instanceof SeriesConflict) setConflicts(error.dates);
          throw error;
        }
      } else {
        await command(key, 'book', { courtId: court.id, ...when, ...who, version: court.version,
          ...advance(get) }, 'Reserva confirmada.');
      }
      close();
      changeDay(when.date);
    }}>
      <div className="pair">
        <Select label="Cancha" name="court" value={court.id} disabled={!!booking}
          onChange={e => {
            const selected = courts.find(c => c.id === e.target.value) ?? court;
            setCourt(selected);
            setConflicts([]);
            if (selected.deposit > 0 && !owner) repeat(false);
          }}>
          {courts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Field label="Fecha" name="date" type="date" value={first} min={today} max={last}
          onChange={e => {setFirst(e.target.value); setConflicts([]);}}/>
      </div>
      <div className="pair" key={court.id}>
        <Field label="Hora de inicio" type="time" name="start" min={court.open} max={court.close} step={court.step * 60}
          defaultValue={slot.court.id === court.id ? slot.start : court.open} onChange={() => setConflicts([])}/>
        <Field label="Duración (minutos)" name="minutes" type="number" min={court.step} step={court.step}
          value={duration || ''} onChange={e => {setDuration(Number(e.target.value)); setConflicts([]);}}/>
      </div>
      {!block && <>
        <small>{booking ? `Renta original ${pesos(booking.price)}` : `Tarifa ${pesos(court.rate)} MXN / hora · Estimado ${pesos(estimate)}`} · {court.open} – {court.close}</small>
        <Field label="Responsable" name="name" maxLength={80} autoComplete="off" defaultValue={booking?.name}/>
        <div className="pair">
          <Field label="Contacto" name="contact" maxLength={120} autoComplete="off" defaultValue={booking?.contact}/>
          <Select label="Canal" name="channel" defaultValue={booking?.channel ?? 'desk'}>
            {booking?.channel === 'web' && <option value="web">Web</option>}
            {Object.entries(channels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </div>
        <Field label="Notas (opcional)" name="notes" required={false} maxLength={500} defaultValue={booking?.notes}/>
      </>}
      {block && <Field name="reason" label="Motivo del bloqueo" maxLength={200}/>}
      {!block && !booking && (court.deposit && !owner ?
        <small>Para crear una serie en esta cancha, el propietario debe autorizar la excepción de anticipo.</small> :
        <label className="check"><input type="checkbox" name="weekly" checked={weekly}
          onChange={e => {repeat(e.target.checked); setConflicts([]);}}/>Repetir cada semana</label>)}
      {weekly && <Weekly key={`${court.id}-${first}`} conflicts={conflicts} dates={dates} waiver={court.deposit > 0}/>}
      {!block && !booking && !weekly && <Advance key={`${court.id}-${Math.min(court.deposit, estimate)}`}
        owner={owner} required={Math.min(court.deposit, estimate)}/>}
    </Form>
  </Dialog>;
}
