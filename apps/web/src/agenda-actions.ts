import { type Booking, type Inquiry, minutes } from './client.ts';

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
  return {
    ended, extended,
    start: confirmed && started && !ended && !booking.incident,
    close: active,
    edit: editable && !extended && !booking.seriesId && !booking.account?.paid && !booking.account?.payments.length,
    cancel: (editable && (owner || !booking.account?.paid)) || (owner && booking.status === 'block'),
    extend: (confirmed || active) && !ended && !booking.incident && booking.end < closing &&
      !bookings.some(other => other.courtId === booking.courtId && other.start === booking.end),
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

export function requestActions(item: Inquiry, day: string, bookings: Booking[]) {
  const end = minutes(item.start) + item.minutes;
  const occupied = item.date === day && bookings.some(booking =>
    booking.courtId === item.courtId && booking.end > item.start && minutes(booking.start) < end);
  return { approve: !occupied, requestDeposit: !occupied && item.status === 'pending' };
}
