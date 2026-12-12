import { createHmac, timingSafeEqual } from 'node:crypto';

export interface VerifiedPayment {
  id: string;
  seller: string;
  reference: string;
  currency: string;
  cents: number;
  status: string;
  detail: string;
  live: boolean;
  refunded: number;
}

export interface Gateway {
  seller: string;
  create(input: { reference: string; cents: number; from: Date; until: Date }): Promise<{ id: string; url: string }>;
  payment(id: string): Promise<VerifiedPayment>;
  find(reference: string): Promise<string[]>;
  refund(id: string, key: string): Promise<{ id: string; status: string }>;
  verify(id: string, requestId: string, signature: string, now: Date): boolean;
}

export type Transport = (request: {
  method: 'GET' | 'POST';
  path: string;
  headers: Record<string, string>;
  body?: string;
}) => Promise<{ status: number; body: string }>;

const digits = /^[1-9]\d{0,24}$/;
const identifier = /^[A-Za-z0-9_-]{1,128}$/;

function requireValid(ok: unknown): asserts ok {
  if (!ok) throw new Error('Contrato de Mercado Pago inválido');
}

function object(value: unknown): Record<string, unknown> {
  requireValid(value && typeof value === 'object' && !Array.isArray(value));
  return value as Record<string, unknown>;
}

function field(value: unknown, pattern = identifier) {
  requireValid(typeof value === 'string' && pattern.test(value));
  return value;
}

function cents(value: unknown) {
  const decimal = field(value, /^\d{1,14}(?:\.\d{1,2}0*)?$/);
  const [whole, fraction = ''] = decimal.split('.');
  const result = Number(`${whole}${fraction.padEnd(2, '0').slice(0, 2)}`);
  requireValid(Number.isSafeInteger(result));
  return result;
}

// Node 24 permite conservar el literal decimal JSON sin pasar por aritmética binaria.
function price(amount: number) {
  requireValid(Number.isSafeInteger(amount) && amount > 0);
  const value = String(amount).padStart(3, '0');
  const json = JSON as JSON & { rawJSON(decimal: string): object };
  return json.rawJSON(`${value.slice(0, -2)}.${value.slice(-2)}`);
}

// Solo para pruebas de contrato. No hay cliente HTTP, reintentos ni credenciales por defecto.
export function preferences(
  { seller, testToken, webhookSecret }: { seller: string; testToken: string; webhookSecret: string },
  send: Transport,
): Gateway {
  field(seller, digits);
  requireValid(/^TEST-[a-zA-Z0-9_-]+$/.test(testToken) && webhookSecret.trim().length > 0);

  async function request(path: string, payload?: object, key?: string) {
    const headers: Record<string, string> = { Authorization: `Bearer ${testToken}` };
    if (payload) headers['Content-Type'] = 'application/json';
    if (key !== undefined) headers['X-Idempotency-Key'] = field(key);
    try {
      const response = await send({
        method: payload ? 'POST' : 'GET', path, headers, body: JSON.stringify(payload),
      });
      requireValid(response.status === 200 || (payload && response.status === 201));
      return object(JSON.parse(response.body, (_key, value: unknown, context?: { source?: string }) =>
        typeof value === 'number' ? context?.source : value,
      ));
    } catch {
      // Los errores de transporte y parseo pueden incluir cabeceras o datos del comprador.
      throw new Error('Respuesta de Mercado Pago no verificable');
    }
  }

  return {
    seller,
    async create({ reference, cents: amount, from, until }) {
      requireValid(until > from);
      const result = await request('/checkout/preferences', {
        external_reference: field(reference),
        items: [{ title: 'Reserva de cancha', quantity: 1, currency_id: 'MXN', unit_price: price(amount) }],
        expires: true, expiration_date_from: from.toISOString(), expiration_date_to: until.toISOString(),
        binary_mode: true,
        payment_methods: { excluded_payment_types: [{ id: 'ticket' }, { id: 'bank_transfer' }] },
      });
      requireValid(result.collector_id === seller && result.external_reference === reference);
      requireValid(result.live_mode === undefined || result.live_mode === false);
      requireValid(result.site_id === undefined || result.site_id === 'MLM');
      requireValid(result.marketplace_fee === undefined || cents(result.marketplace_fee) === 0);
      requireValid(Array.isArray(result.items) && result.items.length === 1);
      const item = object(result.items[0]);
      requireValid(item.currency_id === 'MXN' && item.quantity === '1' && cents(item.unit_price) === amount);
      const id = field(result.id);
      requireValid(typeof result.init_point === 'string' && URL.canParse(result.init_point));
      const url = new URL(result.init_point);
      requireValid(['https://www.mercadopago.com.mx', 'https://www.mercadopago.com'].includes(url.origin)
        && !url.username && !url.password && !url.hash
        && ['/checkout/v1/redirect', '/mlm/checkout/start'].includes(url.pathname)
        && url.search === `?pref_id=${id}`);
      return { id, url: url.href };
    },
    async payment(id) {
      const p = await request(`/v1/payments/${field(id, digits)}`);
      requireValid(p.id === id && p.collector_id === seller && p.live_mode === false && p.currency_id === 'MXN');
      const amount = cents(p.transaction_amount);
      const refunded = cents(p.transaction_amount_refunded);
      requireValid(amount > 0 && refunded <= amount);
      return {
        id, seller, reference: field(p.external_reference), currency: p.currency_id,
        cents: amount, refunded, status: field(p.status), detail: field(p.status_detail), live: p.live_mode,
      };
    },
    async find(reference) {
      const query = new URLSearchParams({ external_reference: field(reference), 'collector.id': seller,
        sort: 'date_created', criteria: 'asc' });
      const page = await request(`/v1/payments/search?${query}`);
      requireValid(Array.isArray(page.results));
      if (page.paging) requireValid(Number(object(page.paging).total) === page.results.length);
      return page.results.map((row: unknown) => {
        const p = object(row);
        requireValid(p.external_reference === reference && p.collector_id === seller && p.live_mode === false);
        return field(p.id, digits);
      });
    },
    async refund(id, key) {
      const result = await request(`/v1/payments/${field(id, digits)}/refunds`, {}, field(key));
      requireValid(result.payment_id === id && cents(result.amount) > 0);
      return { id: field(result.id, digits), status: field(result.status) };
    },
    verify(id, requestId, signature, now) {
      if (typeof id !== 'string' || !digits.test(id) || typeof requestId !== 'string' ||
          !identifier.test(requestId) || typeof signature !== 'string' || signature.length > 128) return false;
      const parts = signature.split(',').map((part) => part.trim()).sort().join(',');
      const match = /^ts=(\d{10}|\d{13}),v1=([a-f0-9]{64})$/i.exec(parts);
      const timestamp = match?.[1];
      const digest = match?.[2];
      if (!timestamp || !digest) return false;
      const ms = Number(timestamp) * (timestamp.length === 10 ? 1000 : 1);
      if (!Number.isFinite(now.getTime()) || Math.abs(now.getTime() - ms) > 300_000) return false;
      const manifest = `id:${id};request-id:${requestId};ts:${timestamp};`;
      const expected = createHmac('sha256', webhookSecret).update(manifest).digest();
      return timingSafeEqual(expected, Buffer.from(digest, 'hex'));
    },
  };
}
