import { useEffect, useRef, useState } from 'react';
import { CourtNavigation, TimeNavigation, useCompactAgenda } from './court-navigation.tsx';
import { Advance, advance, Bill } from './account.tsx';
import { Weekly } from './series.tsx';
import { SeriesConflict } from './client.ts';
import { quote } from './money.ts';
import { type Booking, type Court, type Workspace, dateIn, hourIn, dayLabel, pesos, shiftDay, time, minutes } from './client.ts';
import { DateFilter, Dialog, Field, Form, Icon, Select } from './ui.tsx';
import type { Inquiry } from './client.ts';
import { bookingActions, type Decision, inquiryLabels, openings, requestActions, requestsAt } from './agenda-actions.ts';
import { RequestDialog } from './requests.tsx';
import { ActionCell, type SlotAction } from './slot-menu.tsx';

const labels = { confirmed: 'Confirmada', active: 'En uso', closed: 'Finalizada', block: 'Inhabilitado', hold: 'En pago' };
const channels: Record<string,string> = { desk: 'Mostrador', phone: 'Teléfono', whatsapp: 'WhatsApp' };
type Mode = 'view' | 'new' | 'bill' | 'payment' | 'edit' | 'extend' | 'cancel' | 'start' | 'close';
type Slot = { court: Court; start: string; duration: number; booking?: Booking; block?: boolean; weekly?: boolean; mode?: Mode };
type RequestSelection = { item: Inquiry; action?: Decision };

function inquiryMenu(items: Inquiry[], choose: (selection: RequestSelection) => void) {
  const actions: SlotAction[] = items.map(item => ({
    key:item.id, text: items.length === 1 ? 'Ver solicitud' : item.name, icon:'inbox',
    detail: `${items.length === 1 ? `${item.name} · ` : ''}${item.start} – ${time(minutes(item.start) + item.minutes)} · ${inquiryLabels[item.status]}`,
    run: () => choose({item}),
  }));
  const item = items[0];
  if (item && items.length === 1) {
    const options = requestActions(item);
    if (options.approve) actions.push({text:'Aprobar solicitud', icon:'check', run:() => choose({item,action:'approve'})});
    if (options.requestDeposit) actions.push({text:'Pedir anticipo', icon:'receipt', run:() => choose({item,action:'requestDeposit'})});
    actions.push({text:'Rechazar solicitud', icon:'close', danger:true, run:() => choose({item,action:'reject'})});
  }
  return actions;
}

function slotMenu(slot: Slot, owner: boolean, space: Workspace, today: string, now: string, open: (slot: Slot) => void) {
  const {court, booking} = slot;
  const actions: SlotAction[] = [];
  if (!booking) {
    actions.push({text:'Nueva reserva', icon:'plus', run:() => open(slot)});
    if (owner || !court.deposit) actions.push({text:'Crear horario fijo', icon:'repeat', run:() => open({...slot,weekly:true})});
    if (owner) actions.push({text:'Bloquear horario', icon:'block', run:() => open({...slot,block:true})});
    return actions;
  }
  const can = bookingActions(booking, owner, space.day, today, now, court.close, space.data.bookings);
  const go = (mode: Mode) => () => open({...slot,mode});
  actions.push({text:'Ver detalles', icon:'info', run:go('view')});
  if (booking.status === 'hold') actions.push({text:'Actualizar estado', icon:'refresh', run:() => space.refresh('')});
  if (can.start) actions.push({text:'Iniciar visita', icon:'play', run:go('start')});
  if (can.close) actions.push({text:'Cerrar visita', icon:'check', run:go('close')});
  if (can.bill) actions.push({text:'Ver cuenta', icon:'receipt', run:go('bill')});
  if (can.payment) actions.push({text:'Registrar cobro', icon:'review', run:go('payment')});
  if (can.edit) actions.push({text:'Editar reserva', icon:'edit', run:go('edit')});
  if (can.extend) actions.push({text:'Extender reserva', icon:'clock', run:go('extend')});
  if (can.cancel) actions.push({text:booking.status === 'block' ? 'Retirar bloqueo' : 'Cancelar reserva',
    icon:'close', danger:true, run:go('cancel')});
  return actions;
}

function DayTable({ courts, space, open, choose, today, now, available, mobileCourts, select }: {
  courts: Court[]; space: Workspace; open: (slot: Slot) => void; choose: (selection: RequestSelection) => void;
  today: string; now: string; available: ReturnType<typeof openings>;
  mobileCourts?: Court[]; select: (id: string) => void;
}) {
  const grid = useRef<HTMLElement>(null);
  const [scrollable, setScrollable] = useState(false);
  useEffect(() => {
    const root = grid.current;
    const table = root?.querySelector('table');
    if (!root || !table) return;
    const resize = new ResizeObserver(() => setScrollable(root.scrollHeight > root.clientHeight || root.scrollWidth > root.clientWidth));
    resize.observe(root);
    resize.observe(table);
    return () => resize.disconnect();
  },[]);
  const {bookings, requests} = space.data;
  const owner = space.membership.role === 'owner';
  const pending = requests.filter(item => item.date === space.day &&
    (item.date > today || (item.date === today && item.start > now)));
  const boundaries = new Set<number>();
  for (const c of courts) {
    for (let t = minutes(c.open); t <= minutes(c.close); t += c.step) boundaries.add(t);
  }
  for (const b of bookings.filter(b => courts.some(c => c.id === b.courtId))) {
    boundaries.add(minutes(b.start));
    boundaries.add(minutes(b.end));
  }
  const rows = [...boundaries].sort((a,b) => a-b).slice(0,-1);
  const durations = new Map(available.map(s => [`${s.court.id}/${s.start}`, s.duration]));
  const current = space.day === today ? rows.find((t,i) => t <= minutes(now) &&
    minutes(now) < (rows[i+1] ?? Math.max(...boundaries))) : undefined;
  return <>
    {mobileCourts && <TimeNavigation grid={grid} rows={rows} current={current} next={available[0]?.start}/>}
    <section className="grid-wrap" aria-label="Agenda por cancha" tabIndex={scrollable ? 0 : undefined} ref={grid}>
    <table>
      <caption className="sr">Horarios por cancha del {dayLabel(space.day)}</caption>
      <thead><tr><th scope="col"><Icon name="clock"/><span className="sr">Hora</span></th>
        {courts.map(c => <th key={mobileCourts ? 'selected' : c.id} scope="col" aria-label={c.name}>
          {mobileCourts ? <CourtNavigation grid={grid} courts={mobileCourts} court={c} select={select}/> :
            <div className="court-title"><Icon name="court"/><div>{c.name}<small>{pesos(c.rate)} / h</small></div></div>}
        </th>)}
      </tr></thead>
      <tbody>{rows.map(minute => <tr key={minute} data-minute={minute} className={minute % 60 === 0 ? 'hour' : undefined}>
        <th scope="row" aria-current={minute === current ? 'time' : undefined}>{time(minute)}</th>
        {courts.map(court => {
          const start = time(minute);
          const booking = bookings.find(b => b.courtId === court.id && b.start <= start && start < b.end);
          if (booking && booking.start < start) return null;
          const duration = booking?.minutes ?? durations.get(`${court.id}/${start}`);
          if (!duration) {
            return <td key={court.id} className="shut"><span className="sr">No disponible</span></td>;
          }
          const span = booking ? rows.filter(t => t >= minute && t < minutes(booking.end)).length : 1;
          const slot = {court, start, booking, duration};
          const items = requestsAt(pending, space.day, court.id, start, booking?.end);
          const indicator = items.length > 1 || (items.length && booking) ? items.length :
            items[0] && ({pending:'Pendiente', waiting:'En espera', deposit:'Anticipo'} as const)[items[0].status];
          const commands = slotMenu(slot, owner, space, today, now, open);
          const inquiries = inquiryMenu(items, choose);
          const reviewFirst = !booking && items.length > 0;
          const availability = items.length ? `Disponible · ${items.length} ${items.length === 1 ? 'solicitud' : 'solicitudes'}` : 'Disponible';
          return <ActionCell key={`${court.id}-${booking?.id ?? 'free'}`} rowSpan={span}
            title={`${court.name} · ${start}${booking ? ` – ${booking.end}` : ''}`}
            summary={booking ? [booking.name,labels[booking.status]].filter(Boolean).join(' · ') : availability}
            indicator={indicator} actions={reviewFirst ? inquiries : commands} secondary={reviewFirst ? commands : inquiries}>
            {booking ? <button type="button" className={`slot ${booking.status}`} onClick={() => open(slot)}>
              <strong>{booking.name || labels[booking.status]}</strong>
              <small>{booking.start} – {booking.end} · {labels[booking.status]}</small>
              {booking.seriesId && <small className="recurring"><Icon name="repeat"/>Horario fijo</small>}
              {booking.account && <small>{booking.account.balance ? `Saldo ${pesos(booking.account.balance)}` : 'Liquidada'}</small>}
              {booking.incident && <small>Verificar entrega</small>}
            </button> : <button type="button" className="available" aria-label={`Reservar ${court.name} a las ${start}`}
              onClick={() => open(slot)}><Icon name="plus" /></button>}
          </ActionCell>;
        })}
      </tr>)}</tbody>
    </table>
    </section>
  </>;
}

export function Calendar({space, changeDay, filter, setFilter}: {
  space: Workspace; changeDay: (day: string) => void; filter: string; setFilter: (courtId:string) => void;
}) {
  const {data, venue, day} = space;
  const [slot, setSlot] = useState<Slot | null>(null);
  const [selection, choose] = useState<RequestSelection | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick(t => t + 1), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const courts = data.courts.filter(c => c.venueId === venue?.id);
  const compact = useCompactAgenda();
  const selected = courts.find(c => c.id === filter) ?? (compact ? courts[0] : undefined);
  const visible = selected ? [selected] : courts;
  const first = visible[0];
  const today = venue ? dateIn(venue.zone) : data.today;
  const now = hourIn(venue?.zone ?? 'America/Mexico_City');
  const available = openings(visible, data.bookings, day, today, now, data.horizon);
  const next = available[0];
  const total = data.bookings.filter(b => b.status !== 'block' && b.status !== 'hold' && visible.some(c => c.id === b.courtId)).length;
  return <>
    <div className="heading spread">
      <div>
        <div className="row"><h1>Agenda</h1><span className="badge">{total} {total === 1 ? 'reserva' : 'reservas'}</span></div>
        <p className="muted">{dayLabel(day)}</p>
      </div>
      {next && <div className="row">
        {space.membership.role === 'owner' && <button type="button" onClick={() => setSlot({...next,block:true})}><Icon name="block"/>Bloquear horario</button>}
        <button type="button" className="primary" onClick={() => setSlot(next)}>
          <Icon name="plus"/>Nueva reserva
        </button>
      </div>}
    </div>
    {first ? <>
      <div className="spread tools">
        <div className="row">
          <button type="button" aria-current={day === today ? 'date' : undefined} onClick={() => changeDay(today)}>Hoy</button>
          <div className="day-picker">
            <button type="button" className="icon" aria-label="Día anterior" onClick={() => changeDay(shiftDay(day, -1))}><Icon name="left"/></button>
            <DateFilter aria-label="Día de agenda" value={day} commit={changeDay}/>
            <button type="button" className="icon" aria-label="Día siguiente" onClick={() => changeDay(shiftDay(day, 1))}><Icon name="right"/></button>
          </div>
        </div>
        {!compact && <select aria-label="Filtrar cancha" value={selected?.id ?? ''} onChange={e => setFilter(e.target.value)}>
          <option value="">Todas las canchas</option>
          {courts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>}
      </div>
      {!next && <p className="muted" role="status">{day < today ? 'Fecha pasada. Puedes consultar las reservas de ese día.' :
        day >= shiftDay(today, data.horizon) ? 'Esta fecha aún no admite reservas.' : 'No quedan horarios disponibles para esta selección.'}</p>}
      <DayTable courts={visible} space={space} open={setSlot} choose={choose} today={today} now={now}
        available={available} mobileCourts={compact ? courts : undefined} select={setFilter}/>
      <div className="spread agenda-footer">
        <p className="muted">Hora local · {venue?.zone}</p>
        <p className="muted">Acciones del horario con clic derecho, Shift + F10 o el botón de tres puntos.</p>
      </div>
    </> : <p className="empty">{space.membership.role === 'owner' ?
      'Agrega una sede y una cancha desde Configuración para comenzar.' : 'Esta sede no tiene canchas disponibles.'}</p>}
    {slot && <SlotDialog space={space} courts={courts} slot={slot} changeDay={changeDay} close={() => setSlot(null)} />}
    {selection && <RequestDialog space={space} item={selection.item} initialAction={selection.action} close={() => choose(null)}/>}
  </>;
}

function SlotDialog({ space, courts, slot, changeDay, close }: {
  space: Workspace; courts: Court[]; slot: Slot; changeDay: (day: string) => void; close: () => void;
}) {
  const {booking, block} = slot;
  const {day, command} = space;
  const [mode, setMode] = useState<Mode>(slot.mode ?? (booking ? 'view' : 'new'));
  const [court, setCourt] = useState(slot.court);
  const [start, setStart] = useState(slot.start);
  const [duration, setDuration] = useState(slot.duration);
  const [weekly, repeat] = useState(!!slot.weekly);
  const [first, setFirst] = useState(day);
  const [conflicts, setConflicts] = useState<string[]>([]);
  const estimate = Number.isInteger(duration) && duration > 0 && duration <= 1440 ? quote(court.rate, duration) : 0;
  const owner = space.membership.role === 'owner';
  const zone = space.venue?.zone ?? 'America/Mexico_City';
  const today = dateIn(zone);
  const last = shiftDay(today, space.data.horizon - 1);
  const dates: string[] = [];
  if (weekly && first >= today && first <= last) {
    for (let date = first; date <= last; date = shiftDay(date, 7)) dates.push(date);
  }
  const now = hourIn(zone);
  const can = booking && bookingActions(booking, owner, day, today, now, court.close, space.data.bookings);
  const paid = booking?.account?.paid ?? 0;
  if (booking?.account && (mode === 'bill' || mode === 'payment')) {
    return <Bill booking={booking} account={booking.account} space={space} close={close} payment={mode === 'payment'}/>;
  }
  if (booking && can && mode === 'extend') return <Dialog title="Extender reserva" close={close}>
    <p>{court.name} · {booking.name} · {day}</p>
    <p>La extensión comenzará a las {booking.end}. Se cobrará según las condiciones acordadas al reservar.</p>
    {can.extend ? <Form submit="Confirmar extensión" save={async (get,key) => {
      await command(key, 'extend', {id:booking.id,version:booking.version,minutes:Number(get('extra'))},
        'Extensión autorizada. La cuenta está actualizada.');
      close();
    }}>
      <Field label="Minutos adicionales" type="number" name="extra" min="1" step="1"
        max={can.extensionLimit} defaultValue={Math.min(30,can.extensionLimit)}/>
    </Form> : <p role="alert">Ya no es posible extender esta reserva. Actualiza la agenda.</p>}
  </Dialog>;
  if (booking && can && (mode === 'view' || mode === 'start' || mode === 'close')) {
    const visit = can.start || can.close ? <Form submit={can.start ? 'Iniciar visita' : 'Cerrar visita'} save={async (_, key) => {
      await command(key, can.start ? 'start' : 'close', {id: booking.id, version: booking.version},
        can.start ? 'Visita iniciada.' : 'Entrega registrada.');
      close();
    }}>
      {can.close && <label className="check"><input type="checkbox" name="delivered" required/>Verifiqué la entrega de la cancha</label>}
    </Form> : null;
    if (mode === 'start' || mode === 'close') return <Dialog title={mode === 'start' ? 'Iniciar visita' : 'Cerrar visita'} close={close}>
      <h2>{booking.name}</h2>
      <p>{court.name} · {booking.start} – {booking.end} · {dayLabel(day)}</p>
      {visit ?? <p role="alert" className="error">Ya no puedes iniciar esta visita. Actualiza la agenda.</p>}
    </Dialog>;
    return <Dialog title={booking.name || labels[booking.status]} close={close}>
    <span className={`badge ${booking.status}`}>{labels[booking.status]}</span>
    {booking.seriesId && <small className="recurring"><Icon name="repeat"/>Horario fijo semanal</small>}
    <h2>{court.name} · {booking.start} – {booking.end}</h2>
    <p>{dayLabel(day)}</p>
    {booking.account && <>
      {can.extended && <small>Fin original {time(minutes(booking.start) + booking.originalMinutes)} · {booking.minutes - booking.originalMinutes} min extra</small>}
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
    {can.ended && can.close && <p className="error">Horario vencido. Verifica la entrega física de la cancha.</p>}
    {booking.status === 'confirmed' && !can.start && !booking.incident && <small>La visita solo puede iniciarse dentro del horario confirmado.</small>}
    {visit}
    <div className="row">
      {can.extend && <button type="button" onClick={() => setMode('extend')}>Extender reserva</button>}
      {can.edit && <button type="button" onClick={() => setMode('edit')}>Editar reserva</button>}
      {can.cancel && <button type="button" className="danger-link"
        onClick={() => setMode('cancel')}>{booking.status === 'block' ? 'Retirar bloqueo' : 'Cancelar reserva'}</button>}
    </div>
  </Dialog>;
  }
  if (booking && mode === 'cancel') return <Dialog title={booking.status === 'block' ? 'Retirar bloqueo' : 'Cancelar reserva'} close={close}>
    <p>{court.name} · {day} · {booking.start} – {booking.end}</p>
    {booking.seriesId && <p>Solo se omitirá esta fecha. El horario fijo seguirá vigente.</p>}
    {paid > 0 && <p className="error">Quedará una devolución pendiente de {pesos(paid)} MXN. Contacta al responsable para resolverla.</p>}
    <Form submit="Confirmar cancelación" danger save={async (get, key) => {
      await command(key, 'cancel', { id: booking.id, version: booking.version, reason: get('reason') }, 'Horario liberado.');
      close();
    }}>
      <Field label="Motivo" name="reason" maxLength={200}/>
    </Form>
  </Dialog>;
  return <Dialog title={booking ? 'Editar reserva' : block ? 'Bloquear horario' : 'Nueva reserva'} close={close}>
    <Form submit={booking ? 'Guardar cambios' : block ? 'Confirmar bloqueo' : weekly ? 'Crear horario fijo' : 'Confirmar reserva'} save={async (get, key) => {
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
            reason:get('reason') || undefined},'Horario fijo creado.');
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
            const next = openings([selected],first === day ? space.data.bookings : [],first,today,now,space.data.horizon);
            const match = next.find(s => s.start === start) ?? next[0];
            setStart(match?.start ?? selected.open);
            setDuration(match?.duration ?? selected.step);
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
        <Field label="Hora de inicio" type="time" name="start" min={court.open} max={time(minutes(court.close) - court.step)} step={court.step * 60}
          defaultValue={start} onChange={e => {setStart(e.target.value); setConflicts([]);}}/>
        <Field label="Duración (minutos)" name="minutes" type="number" min={court.step} step={court.step}
          max={start && start < court.close ? minutes(court.close) - minutes(start) : undefined}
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
        <small>Para crear un horario fijo en esta cancha, el propietario debe autorizar la excepción de anticipo.</small> :
        <label className="check"><input type="checkbox" name="weekly" checked={weekly}
          onChange={e => {repeat(e.target.checked); setConflicts([]);}}/>Repetir cada semana</label>)}
      {weekly && <Weekly key={`${court.id}-${first}`} conflicts={conflicts} dates={dates} waiver={court.deposit > 0}/>}
      {!block && !booking && !weekly && <Advance key={`${court.id}-${Math.min(court.deposit, estimate)}`}
        owner={owner} required={Math.min(court.deposit, estimate)}/>}
    </Form>
  </Dialog>;
}
