import { useState } from 'react';
import { type Booking, type Court, type Workspace, dateIn, dayLabel, pesos, shiftDay } from './client.ts';
import { Dialog, Field, Form, Icon, Select } from './ui.tsx';

const labels = { confirmed: 'Confirmada', active: 'En uso', closed: 'Finalizada', block: 'Fuera de servicio', hold: 'En pago' };
const channels: Record<string,string> = { desk: 'Mostrador', phone: 'Teléfono', whatsapp: 'WhatsApp' };
const time = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const minutes = (hhmm: string) => Number(hhmm.slice(0,2)) * 60 + Number(hhmm.slice(3,5));
type Slot = { court: Court; start: string; booking?: Booking; block?: boolean };

function DayTable({ courts, bookings, open }: { courts: Court[]; bookings: Booking[]; open: (slot: Slot) => void }) {
  const first = Math.min(...courts.map(c => minutes(c.open)));
  const last = Math.max(...courts.map(c => minutes(c.close)));
  const step = Math.min(...courts.map(c => c.step));
  const rows = Array.from({ length: Math.ceil((last - first) / step) }, (_, i) => first + i * step);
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
          if (!booking && (start < court.open || start >= court.close)) {
            return <td key={court.id} className="shut"><span className="sr">Cerrado</span></td>;
          }
          if (!booking && (minute - minutes(court.open)) % court.step !== 0) return null;
          const span = booking ? Math.ceil((minutes(booking.end) - minute) / step) : court.step / step;
          return <td key={court.id} rowSpan={span}>
            {booking ? <button type="button" className={`slot ${booking.status}`} onClick={() => open({court, start, booking})}>
              <strong>{booking.name || labels[booking.status]}</strong>
              <small>{booking.start} – {booking.end} · {labels[booking.status]}</small>
            </button> : <button type="button" className="available" aria-label={`Reservar ${court.name} a las ${start}`}
              onClick={() => open({court, start})}><Icon name="plus" /></button>}
          </td>;
        })}
      </tr>)}</tbody>
    </table>
  </section>;
}

export function Calendar({space, changeDay}: {space: Workspace; changeDay: (day: string) => void}) {
  const {data, venue, day} = space;
  const [filter, setFilter] = useState('');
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
        <button type="button" onClick={() => setSlot({court:first,start:first.open,block:true})}>Bloquear horario</button>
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
  const needsReason = block || (!booking && court.deposit > 0);
  if (booking && mode === 'view') return <Dialog title={booking.name || labels[booking.status]} close={close}>
    <span className={`badge ${booking.status}`}>{labels[booking.status]}</span>
    <h2>{court.name} · {booking.start} – {booking.end}</h2>
    <p>{dayLabel(day)}</p>
    {booking.status !== 'block' && <>
      <div className="spread item"><span>Renta</span><strong>{pesos(booking.price)} MXN</strong></div>
      <p>{booking.contact} · {channels[booking.channel] ?? booking.channel}</p>
    </>}
    {booking.notes && <p className="muted">{booking.notes}</p>}
    <div className="row">
      {booking.status === 'confirmed' && <button type="button" onClick={() => setMode('edit')}>Editar reserva</button>}
      {['confirmed','block'].includes(booking.status) && <button type="button" className="danger-link"
        onClick={() => setMode('cancel')}>{booking.status === 'block' ? 'Retirar bloqueo' : 'Cancelar reserva'}</button>}
    </div>
  </Dialog>;
  if (booking && mode === 'cancel') return <Dialog title={booking.status === 'block' ? 'Retirar bloqueo' : 'Cancelar reserva'} close={close}>
    <p>{court.name} · {day} · {booking.start} – {booking.end}</p>
    <Form submit="Confirmar cancelación" danger save={async (get, key) => {
      await command(key, 'cancel', { id: booking.id, version: booking.version, reason: get('reason') }, 'Horario liberado.');
      close();
    }}>
      <Field label="Motivo" name="reason" maxLength={200}/>
    </Form>
  </Dialog>;
  return <Dialog title={booking ? 'Editar reserva' : block ? 'Bloquear horario' : 'Nueva reserva'} close={close}>
    <Form submit={booking ? 'Guardar cambios' : block ? 'Confirmar bloqueo' : 'Confirmar reserva'} save={async (get, key) => {
      const when = { date: get('date'), start: get('start'), minutes: Number(get('minutes')) };
      const who = { name: get('name'), contact: get('contact'), channel: get('channel'), notes: get('notes') };
      if (booking) {
        await command(key, 'edit', { id: booking.id, version: booking.version, ...when, ...who }, 'Reserva actualizada.');
      } else if (block) {
        await command(key, 'block', { courtId: court.id, ...when, reason: get('reason') }, 'Horario bloqueado.');
      } else {
        await command(key, 'book', { courtId: court.id, ...when, ...who, version: court.version,
          reason: needsReason ? get('reason') : undefined }, 'Reserva confirmada.');
      }
      close();
      changeDay(when.date);
    }}>
      <div className="pair">
        <Select label="Cancha" name="court" value={court.id} disabled={!!booking}
          onChange={e => setCourt(courts.find(c => c.id === e.target.value) ?? court)}>
          {courts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Field label="Fecha" name="date" type="date" defaultValue={day}/>
      </div>
      <div className="pair" key={court.id}>
        <Field label="Hora de inicio" type="time" name="start" min={court.open} max={court.close} step={court.step * 60}
          defaultValue={slot.court.id === court.id ? slot.start : court.open}/>
        <Field label="Duración (minutos)" name="minutes" type="number" min={court.step} step={court.step}
          defaultValue={booking?.minutes ?? 60}/>
      </div>
      {!block && <>
        <small>{booking ? `Renta original ${pesos(booking.price)}` : `Tarifa ${pesos(court.rate)} MXN / hora`} · {court.open} – {court.close}</small>
        <Field label="Responsable" name="name" maxLength={80} autoComplete="off" defaultValue={booking?.name}/>
        <div className="pair">
          <Field label="Contacto" name="contact" maxLength={120} autoComplete="off" defaultValue={booking?.contact}/>
          <Select label="Canal" name="channel" defaultValue={booking?.channel ?? 'desk'}>
            {Object.entries(channels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </div>
        <Field label="Notas (opcional)" name="notes" required={false} maxLength={500} defaultValue={booking?.notes}/>
      </>}
      {needsReason && <Field label={block ? 'Motivo del bloqueo' : `Motivo para omitir anticipo de ${pesos(court.deposit)} (solo propietario)`}
        name="reason" maxLength={200}/>}
    </Form>
  </Dialog>;
}
