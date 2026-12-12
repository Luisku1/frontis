// Estimación para la captura. El servidor valida el importe y determina los cargos.
export function quote(rate: number, minutes: number) {
  return Number((BigInt(rate) * BigInt(minutes) + 30n) / 60n);
}

export function cents(value: string) {
  if (!/^\d+([.,]\d{1,2})?$/.test(value)) throw new Error('Usa pesos con un máximo de dos decimales.');
  const [whole, fraction = ''] = value.split(/[.,]/);
  const amount = Number(`${whole}${fraction.padEnd(2, '0')}`);
  if (!Number.isSafeInteger(amount)) throw new Error('Importe fuera de rango.');
  return amount;
}

export function decimal(amount: number) {
  if (!Number.isSafeInteger(amount)) throw new RangeError('Importe inválido.');
  const digits = String(Math.abs(amount)).padStart(3, '0');
  return `${amount < 0 ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

export function pesos(amount: number) {
  const [whole, fraction] = decimal(amount).split('.');
  return `${amount < 0 ? '-' : ''}$${Math.abs(Number(whole)).toLocaleString('es-MX')}.${fraction}`;
}

// Como máximo dos grupos, incluso cuando el usuario introduce una cantidad muy grande.
export function splitCents(total: number, participants: number) {
  if (!Number.isSafeInteger(total) || total < 0 || !Number.isSafeInteger(participants) || participants <= 0) {
    throw new RangeError('El importe en centavos y el número de jugadores deben ser enteros válidos.');
  }
  const remainder = total % participants;
  const each = (total - remainder) / participants;
  return [
    { count: remainder, amount: each + 1 },
    { count: participants - remainder, amount: each },
  ].filter(group => group.count > 0);
}
