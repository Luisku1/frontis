import { type Booking, type Court, type Inquiry, minutes, shiftDay, time } from './client.ts';

function freeMinutes(start: string, closing: string, busy: Booking[]) {
  const limit = busy.reduce((end,b) => b.end <= start ? end : Math.min(end, minutes(b.start)), minutes(closing));
  return Math.max(0, limit - minutes(start));
}

// Recepción puede reservar el bloque en curso mientras no haya terminado.
export function openings(courts: Court[], bookings: Booking[], day: string, today: string, now: string, horizon: number) {
  const result: { court: Court; start: string; duration: number }[] = [];
  if (day < today || day >= shiftDay(today, horizon)) return result;
  for (const court of courts) {
    const busy = bookings.filter(b => b.courtId === court.id);
    const closing = minutes(court.close);
    for (let t = minutes(court.open); t < closing; t += court.step) {
      if (day === today && t + court.step <= minutes(now)) continue;
      const start = time(t);
      const room = freeMinutes(start, court.close, busy);
      const duration = Math.floor(Math.min(60, room) / court.step) * court.step;
      if (duration >= court.step) result.push({court, start, duration});
    }
  }
  return result.sort((a,b) => a.start.localeCompare(b.start));
}

// Las opciones anticipan las comprobaciones de la API. El servidor revalida
// la versión, los permisos y la disponibilidad al confirmar cada operación.
export function bookingActions(booking: Booking, owner: boolean, day: string, today: string,
  now: string, closing: string, bookings: Booking[]) {
  const started = day < today || (day === today && booking.start <= now);
  const ended = day < today || (day === today && booking.end <= now);
  const confirmed = booking.status === 'confirmed';
  const active = booking.status === 'active';
  const editable = confirmed && (owner || !started);
  const extended = booking.minutes > booking.originalMinutes;
  const extensionLimit = freeMinutes(booking.end,closing,bookings.filter(b => b.courtId === booking.courtId));
  return {
    ended, extended,
    start: confirmed && started && !ended && !booking.incident,
    close: active,
    edit: editable && !extended && !booking.seriesId && !booking.account?.paid && !booking.account?.payments.length,
    cancel: (editable && (owner || !booking.account?.paid)) || (owner && booking.status === 'block'),
    extend: (confirmed || active) && !ended && !booking.incident && extensionLimit > 0,
    extensionLimit,
    bill: !!booking.account,
    payment: (booking.account?.balance ?? 0) > 0,
  };
}

export const inquiryLabels = {
  pending: 'Pendiente de confirmar', waiting: 'Lista de espera', deposit: 'Anticipo solicitado',
};

export type Decision = 'approve' | 'requestDeposit' | 'reject';

// Una solicitud se señala una vez, en su inicio o en la ocupación que lo contiene.
export function requestsAt(requests: Inquiry[], day: string, courtId: string, start: string, end?: string) {
  return requests.filter(item => item.date === day && item.courtId === courtId &&
    (end ? item.start >= start && item.start < end : item.start === start));
}

export function requestActions(item: Inquiry) {
  const free = item.occupied === false;
  return { approve: free, requestDeposit: free && item.status === 'pending' };
}
