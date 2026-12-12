import { QueryClient } from '@tanstack/react-query';
export { cents, pesos } from './money.ts';

export const cache = new QueryClient({ defaultOptions: {
  queries: { retry: false, gcTime: 0, refetchOnWindowFocus: 'always' },
} });

export class Uncertain extends Error {}
export class Disconnected extends Error {}
export class Conflict extends Error {}

// Solo una bandera por pestaña. El borrador y la clave de reintento viven en memoria.
export function uncertainOnReload(value?: boolean) {
  try {
    const flag = 'frontis:unchecked';
    if (value === false) sessionStorage.removeItem(flag);
    if (value === true) sessionStorage.setItem(flag, '1');
    return sessionStorage.getItem(flag) === '1';
  } catch {
    return false;
  }
}
export class SeriesConflict extends Error {
  dates: string[];
  constructor(message: string, dates: string[]) {
    super(message);
    this.dates = dates;
  }
}

export async function api<T>(path: string, payload?: object, key?: string): Promise<T> {
  let response: Response;
  let data: T & { error?: string; code?: string; dates?: string[] };
  if (key) uncertainOnReload(true);
  try {
    response = await fetch(`/api/${path}`, {
      method: payload ? 'POST' : 'GET',
      headers: { ...(payload && { 'content-type': 'application/json' }), ...(key && { 'idempotency-key': key }) },
      body: JSON.stringify(payload), cache: 'no-store', signal: AbortSignal.timeout(20000),
    });
    data = await response.json();
  } catch {
    if (key) throw new Uncertain();
    throw new Disconnected('No se pudo comprobar la respuesta. Revisa la conexión.');
  }
  if (key && response.status < 500) uncertainOnReload(false);
  if (!response.ok) {
    if (response.status === 401 && !['me','login','accept'].includes(path)) {
      cache.setQueryData(['me'], null);
    }
    if (response.status >= 500 && key) throw new Uncertain();
    if (response.status >= 500) throw new Disconnected('Servicio no disponible. Revisa la conexión e intenta actualizar.');
    if (response.status === 409 && data.code === 'SERIES_CONFLICT' && data.dates) {
      throw new SeriesConflict(data.error ?? 'Hay fechas ocupadas.', data.dates);
    }
    if (path === 'me' && response.status === 401) return null as T;
    if (response.status === 409) throw new Conflict(data.error || 'La información cambió. Actualiza para continuar.');
    throw new Error(data.error || 'No se pudo completar la operación.');
  }
  return data;
}

export type Membership = { orgId: string; name: string; slug: string; role: 'owner' | 'manager'; venueIds: string[] };
export type User = { id: string; name: string; email: string; memberships: Membership[] };
export type Venue = { id: string; name: string; zone: string };
export type Court = {
  id: string; venueId: string; name: string; open: string; close: string; step: number;
  rate: number; deposit: number; unit: number; tolerance: number; version: number;
};
export type Booking = {
  id: string; courtId: string; start: string; end: string; minutes: number;
  name: string; contact: string; channel: string; notes: string; price: number;
  originalMinutes: number; actualStart: string | null; actualEnd: string | null; account: Account | null;
  status: 'confirmed' | 'active' | 'closed' | 'block' | 'hold'; version: number; seriesId: string | null; incident: boolean;
};
export type Inquiry = {
  id: string; courtId: string; name: string; contact: string; date: string; start: string; minutes: number;
  status: 'pending' | 'waiting' | 'deposit'; deposit: number; version: number; createdAt: string; occupied: boolean;
};
export type Movement = {
  id: string; kind: 'deposit' | 'payment' | 'refund' | 'reversal' | 'online';
  amount: number; reference: string; method: string; createdAt: string; reverses: string | null;
};
export type Account = { total: number; paid: number; balance: number; extra: number; payments: Movement[]; refundDue: number };
export type Refund = { id: string; courtId: string; name: string; amount: number; version: number };
export type Review = { reference: string; cents: number; reason: string; paymentId: string };
export type Series = {
  id: string; courtId: string; name: string; date: string; start: string;
  minutes: number; omissions: string[]; active: boolean;
};
export type Agenda = {
  venues: Venue[]; courts: Court[]; bookings: Booking[]; requests: Inquiry[];
  refunds: Refund[]; reviews: Review[]; series: Series[]; today: string; horizon: number;
};
export type Workspace = {
  user: User; membership: Membership; data: Agenda; venue?: Venue; day: string;
  command: (key: string, action: string, values: object, notice: string) => Promise<{id: string}>;
  refresh: (notice: string) => Promise<void>;
};

export function dateIn(zone: string) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(new Date());
}

export function hourIn(zone: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(new Date());
}

export const time = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
export const minutes = (hhmm: string) => Number(hhmm.slice(0,2)) * 60 + Number(hhmm.slice(3,5));

export function shiftDay(day: string, count: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function dayLabel(day: string) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('es-MX', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
}
