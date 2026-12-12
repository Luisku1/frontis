export class Problem extends Error {
  readonly status: number;
  readonly code: string;
  dates?: string[];
  constructor(message: string, status = 400, code = 'INVALID') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export type Input = Record<string, unknown>;
export function ensure(ok: unknown, message: string, status = 400, code = 'INVALID'): asserts ok {
  if (!ok) throw new Problem(message, status, code);
}
export function text(value: unknown, max = 80, optional = false) {
  if (optional && value == null) return '';
  ensure(typeof value === 'string' && (optional || value.trim()) && value.trim().length <= max, 'Revisa los datos de captura.');
  return value.trim();
}
export function uuid(value: unknown) {
  ensure(typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value), 'Identificador inválido.');
  return value;
}
export function integer(value: unknown, min: number, max: number) {
  ensure(typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max, 'Importe o duración fuera de rango.');
  return value;
}
export function day(value: unknown) {
  ensure(typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value), 'Fecha inválida.');
  return value;
}
export function clock(value: unknown) {
  ensure(typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value), 'Hora inválida.');
  return value;
}
export function minute(value: string) {
  return Number(value.slice(0,2)) * 60 + Number(value.slice(3));
}
export function courtTerms(input: Input) {
  const open = clock(input.open);
  const close = clock(input.close);
  const step = integer(input.step,30,60);
  const unit = integer(input.unit,0,60);
  ensure([30,60].includes(step) && [0,30,60].includes(unit) && open < close &&
    minute(open) % step === 0 && minute(close) % step === 0, 'Revisa el horario y los bloques de la cancha.');
  return { name: text(input.name), open, close, step, unit, rate: integer(input.rate,1,1000000),
    deposit: integer(input.deposit,0,1000000), tolerance: integer(input.tolerance,0,60) };
}

export function person(input: Input, guest = false) {
  const channel = guest ? 'web' : text(input.channel);
  ensure(['web','phone','whatsapp','desk'].includes(channel), 'Canal inválido.');
  return { name: text(input.name), contact: text(input.contact,120), channel, notes: text(input.notes,500,true) };
}

export function rent(rate: number, minutes: number) {
  // Redondeo a centavo más cercano, mitad hacia arriba, solo al final.
  return Number((BigInt(rate) * BigInt(minutes) + 30n) / 60n);
}
