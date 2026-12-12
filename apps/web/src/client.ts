import { QueryClient } from '@tanstack/react-query';

export const cache = new QueryClient({ defaultOptions: {
  queries: { retry: false, gcTime: 0, refetchOnWindowFocus: 'always' },
} });

export class Uncertain extends Error {}

export async function api<T>(path: string, payload?: object, key?: string): Promise<T> {
  let response: Response;
  let data: T & { error?: string };
  try {
    response = await fetch(`/api/${path}`, {
      method: payload ? 'POST' : 'GET',
      headers: { ...(payload && { 'content-type': 'application/json' }), ...(key && { 'idempotency-key': key }) },
      body: JSON.stringify(payload), cache: 'no-store', signal: AbortSignal.timeout(20000),
    });
    data = await response.json();
  } catch {
    if (key) throw new Uncertain();
    throw new Error('No se pudo comprobar la respuesta. Revisa la conexión.');
  }
  if (!response.ok) {
    if (response.status === 401 && !['me','login','accept'].includes(path)) {
      cache.setQueryData(['me'], null);
    }
    if (response.status >= 500 && key) throw new Uncertain();
    if (path === 'me' && response.status === 401) return null as T;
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
  status: 'confirmed' | 'active' | 'closed' | 'block' | 'hold'; version: number; seriesId: string | null;
};
export type Agenda = { venues: Venue[]; courts: Court[]; bookings: Booking[]; today: string; horizon: number };
export type Workspace = {
  user: User; membership: Membership; data: Agenda; venue?: Venue; day: string;
  command: (key: string, action: string, values: object, notice: string) => Promise<{id: string}>;
  refresh: (notice: string) => Promise<void>;
};

export const pesos = (cents: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(cents / 100);

export function cents(value: string) {
  if (!/^\d+([.,]\d{1,2})?$/.test(value)) throw new Error('Usa pesos con un máximo de dos decimales.');
  const [whole, fraction = ''] = value.split(/[.,]/);
  return Number(`${whole}${fraction.padEnd(2, '0')}`);
}

export function dateIn(zone: string) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(new Date());
}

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
