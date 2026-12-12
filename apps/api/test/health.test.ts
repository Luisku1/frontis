import assert from 'node:assert/strict';
import test from 'node:test';
import { createApi } from '../src/http/health.ts';

test('health permanece vivo, readiness refleja la dependencia y correlaciona sin filtrar entradas', async (t) => {
  let available = false;
  let logs = '';
  const api = createApi(async () => {
    if (!available) throw new Error('MARCADOR_INTERNO');
  }, { stream: { write(message: string) { logs += message; } } });
  t.after(() => api.close());
  const ids = new Set();
  for (const [route, status, body] of [
    ['/health', 200, 'ok'], ['/ready', 503, 'unavailable'], ['/ready', 200, 'ready'],
  ] as const) {
    available = body === 'ready';
    const reply = await api.inject({
      url: `${route}?dato=MARCADOR_QUERY`,
      headers: { 'request-id': 'MARCADOR_ID', authorization: 'MARCADOR_HEADER' },
    });
    assert.equal(reply.statusCode, status);
    assert.deepEqual(reply.json(), { status: body });
    const id = reply.headers['x-request-id'];
    assert.ok(typeof id === 'string' && id.length > 0 && logs.includes(id));
    ids.add(id);
  }
  assert.equal(ids.size, 3);
  assert.doesNotMatch(logs, /MARCADOR/);
  assert.match(logs, /PostgreSQL H0 no disponible/);
});
