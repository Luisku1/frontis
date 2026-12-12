import assert from 'node:assert/strict';
import test from 'node:test';
import { preferences, type Transport } from '../src/infrastructure/preferences.ts';

const config = { seller: '42', testToken: 'TEST-ejemplo', webhookSecret: 'ejemplo-local' };
const input = {
  reference: 'intento-1', cents: 29,
  from: new Date('2026-12-12T04:00:00Z'), until: new Date('2026-12-12T04:15:00Z'),
};
const pref = {
  id: '42-pref', collector_id: 42, external_reference: input.reference, site_id: 'MLM',
  items: [{ currency_id: 'MXN', quantity: 1, unit_price: 0.29 }], marketplace_fee: 0,
  init_point: 'https://www.mercadopago.com.mx/checkout/v1/redirect?pref_id=42-pref',
};
const payment = {
  id: 135, collector_id: 42, external_reference: input.reference, currency_id: 'MXN',
  transaction_amount: 0.29, transaction_amount_refunded: 0,
  status: 'approved', status_detail: 'accredited', live_mode: false,
};

function fixture(response: unknown, status = 200) {
  const requests: Parameters<Transport>[0][] = [];
  const gateway = preferences(config, async (request) => {
    requests.push(request);
    return { status, body: typeof response === 'string' ? response : JSON.stringify(response) };
  });
  return { requests, gateway };
}

test('Preferences crea una sola preferencia en MXN a nombre del vendedor sin comisión', async () => {
  const { requests, gateway } = fixture(pref, 201);
  assert.deepEqual(await gateway.create(input), { id: pref.id, url: pref.init_point });
  assert.equal(requests.length, 1);
  const [request] = requests;
  assert.ok(request?.body);
  assert.equal(request.path, '/checkout/preferences');
  assert.equal(request.method, 'POST');
  assert.deepEqual(request.headers, { Authorization: 'Bearer TEST-ejemplo', 'Content-Type': 'application/json' });
  assert.deepEqual(JSON.parse(request.body), {
    external_reference: input.reference,
    items: [{ title: 'Reserva de cancha', currency_id: 'MXN', quantity: 1, unit_price: 0.29 }],
    expires: true, expiration_date_from: input.from.toISOString(), expiration_date_to: input.until.toISOString(),
    binary_mode: true, payment_methods: { excluded_payment_types: [{ id: 'ticket' }, { id: 'bank_transfer' }] },
  });
});

test('Preferences exige importe y vigencia válidos, receptor, sitio y URL de la misma preferencia', async () => {
  const { requests, gateway } = fixture(pref);
  for (const cents of [-1, 0, 0.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(gateway.create({ ...input, cents }));
  }
  await assert.rejects(gateway.create({ ...input, until: input.from }));
  assert.equal(requests.length, 0);
  for (const invalid of [
    { collector_id: 43 }, { external_reference: 'otro' }, { site_id: 'MLA' }, { live_mode: true },
    { marketplace_fee: 1 }, { items: [{ ...pref.items[0], unit_price: 0.3 }] },
    { init_point: pref.init_point.replace('https:', 'http:') },
    { init_point: pref.init_point.replace('.mx', '.mx.example.invalid') },
    { init_point: pref.init_point.replace('42-pref', 'otra') },
    { init_point: pref.init_point.replace('www.', 'persona@www.') },
  ]) {
    await assert.rejects(fixture({ ...pref, ...invalid }).gateway.create(input));
  }
});

test('Preferences no repite un POST incierto ni expone información de transporte', async () => {
  let calls = 0;
  const broken: Transport = async () => { calls++; throw new Error('MARCADOR_PRIVADO'); };
  assert.throws(() => preferences({ ...config, testToken: 'sin-entorno' }, broken));
  const gateway = preferences(config, broken);
  await assert.rejects(gateway.create(input), { message: 'Respuesta de Mercado Pago no verificable' });
  assert.equal(calls, 1);
  for (const { gateway: invalid } of [fixture(pref, 503), fixture('MARCADOR_PRIVADO')]) {
    await assert.rejects(invalid.create(input), { message: 'Respuesta de Mercado Pago no verificable' });
  }
});

test('consulta autorizada verifica identidad y conserva importes e identificadores JSON exactos', async () => {
  const raw = JSON.stringify(payment).replace('"id":135', '"id":9007199254740993');
  const { gateway, requests } = fixture(raw);
  assert.deepEqual(await gateway.payment('9007199254740993'), {
    id: '9007199254740993', seller: '42', reference: 'intento-1', currency: 'MXN',
    cents: 29, refunded: 0, live: false, status: 'approved', detail: 'accredited',
  });
  assert.equal(requests[0]?.path, '/v1/payments/9007199254740993');
  assert.equal(requests[0]?.method, 'GET');
  await assert.rejects(gateway.payment('../other'));
  assert.equal(requests.length, 1);
  for (const invalid of [
    { id: 136 }, { collector_id: 43 }, { currency_id: 'USD' }, { live_mode: true },
    { transaction_amount: -1 }, { transaction_amount_refunded: 1 },
  ]) {
    await assert.rejects(fixture({ ...payment, ...invalid }).gateway.payment('135'));
  }
  const fractional = JSON.stringify(payment).replace('0.29', '0.290000000000000001');
  await assert.rejects(fixture(fractional).gateway.payment('135'));
});

test('conciliación busca todos los pagos del intento y rechaza respuestas parciales o ajenas', async () => {
  const { gateway, requests } = fixture({ results: [payment, { ...payment, id: 136 }], paging: { total: 2 } });
  assert.deepEqual(await gateway.find(input.reference), ['135', '136']);
  assert.equal(requests[0]?.method, 'GET');
  assert.equal(requests[0]?.path, '/v1/payments/search?external_reference=intento-1&collector.id=42&sort=date_created&criteria=asc');
  for (const invalid of [
    { results: [payment], paging: { total: 2 } },
    { results: [{ ...payment, collector_id: 43 }] },
    { results: [{ ...payment, external_reference: 'otro' }] },
  ]) {
    await assert.rejects(fixture(invalid).gateway.find(input.reference));
  }
});

test('devolución completa conserva clave de reintento y estado del proveedor', async () => {
  const refund = { id: 15, payment_id: 135, status: 'pending', amount: 0.29 };
  const { gateway, requests } = fixture(refund, 201);
  for (let n = 0; n < 2; n++) {
    assert.deepEqual(await gateway.refund('135', 'reembolso-1'), { id: '15', status: 'pending' });
  }
  assert.deepEqual(requests[0], requests[1]);
  assert.equal(requests[0]?.method, 'POST');
  assert.equal(requests[0]?.path, '/v1/payments/135/refunds');
  assert.equal(requests[0]?.headers['X-Idempotency-Key'], 'reembolso-1');
  assert.equal(requests[0]?.body, '{}');
  await assert.rejects(gateway.refund('136', 'reembolso-2'));
  await assert.rejects(gateway.refund('135', ''));
});

test('firma HMAC conocida exige ID y petición firmados, fecha reciente y campos sin duplicados', () => {
  const { gateway, requests } = fixture(null);
  const now = new Date(1797048000000);
  const signature = 'ts=1797048000,v1=5256aab6137233616d78b22ba7196de1193eba2ebc76a47a0a8f1bdea0afb1d0';
  assert.ok(gateway.verify('135', 'evento-1', signature, now));
  assert.ok(!gateway.verify('136', 'evento-1', signature, now));
  assert.ok(!gateway.verify('135', 'evento-2', signature, now));
  assert.ok(!gateway.verify('135', 'evento-1', signature, new Date(now.getTime() + 300001)));
  for (const invalid of ['', signature.slice(1), `${signature},ts=1797048000`, signature.replace('aab6', 'aaaa')]) {
    assert.equal(gateway.verify('135', 'evento-1', invalid, now), false);
  }
  assert.equal(requests.length, 0);
});
