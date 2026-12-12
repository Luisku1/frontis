import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import Fastify from 'fastify';
import { createIdentity } from '../src/identity/index.ts';
import { testPool } from './support.ts';

test('identidad real · invitación acotada, aislamiento, credenciales y revocación', async (t) => {
  const pool = await testPool(t);
  const origin = 'http://127.0.0.1:5107';
  const api = Fastify();
  t.after(() => api.close());
  const identity = createIdentity(pool, randomBytes(32).toString('hex'), origin);
  identity.register(api);

  const password = randomBytes(18).toString('hex');
  const email = `owner-${randomUUID()}@example.test`;
  const managerEmail = `staff-${randomUUID()}@example.test`;
  const ownerId = await identity.provision(email, password, 'Propietario de prueba');
  const orgId = randomUUID();
  const otherOrg = randomUUID();
  const venueId = randomUUID();
  const foreignVenue = randomUUID();
  await pool.query(`INSERT INTO organizations (id,name,slug) VALUES ($1,'Uno',$3),($2,'Dos',$4)`,
    [orgId, otherOrg, orgId, otherOrg]);
  await pool.query(`INSERT INTO venues (id,org_id,name,zone)
    VALUES ($1,$2,'Principal','America/Mexico_City'),($3,$4,'Ajena','America/Mexico_City')`,
    [venueId, orgId, foreignVenue, otherOrg]);
  await pool.query("INSERT INTO memberships (org_id,user_id,role) VALUES ($1,$2,'owner')", [orgId, ownerId]);

  const get = (url: string, cookie: string) => api.inject({ url, headers: { cookie } });
  const post = (url: string, payload: Record<string, unknown>, cookie = '') =>
    api.inject({ method: 'POST', url, headers: { origin, cookie }, payload });
  const login = async (email: string) => {
    const result = await post('/api/login', { email, password });
    assert.equal(result.statusCode, 200);
    assert.deepEqual(result.json(), { ok: true });
    const authCookie = result.cookies.find((cookie) => cookie.name.endsWith('session_token'));
    assert.ok(authCookie?.httpOnly);
    assert.ok(!result.cookies.some((cookie) => cookie.name.endsWith('session_data')));
    return `${authCookie.name}=${authCookie.value}`;
  };
  assert.equal((await post('/api/auth/sign-up/email', { email, password, name: 'Alta' })).statusCode, 404);
  assert.equal((await post('/api/login', { email, password: randomUUID() })).statusCode, 401);
  assert.equal((await get('/api/me', '')).statusCode, 401);
  const owner = await login(email);
  const invitation = { orgId, venueId, email: managerEmail };
  assert.equal((await post('/api/invite', invitation)).statusCode, 401);
  assert.equal((await post('/api/invite', { ...invitation, venueId: foreignVenue }, owner)).statusCode, 403);
  assert.equal((await get(`/api/staff?orgId=${otherOrg}`, owner)).statusCode, 403);
  const issue = async () => {
    const result = await post('/api/invite', invitation, owner);
    assert.equal(result.statusCode, 200);
    return result.json<{token: string}>().token;
  };
  const accept = (token: string, secret = password) => post('/api/accept', {
    name: 'Gestor', password: secret, token, role: 'owner', orgId: otherOrg, venueId: foreignVenue,
  });
  const stale = await issue();
  const valid = await issue();
  assert.equal((await accept(stale)).statusCode, 400);
  assert.equal((await accept(valid)).statusCode, 200);
  assert.equal((await accept(valid)).statusCode, 400);

  const manager = await login(managerEmail);
  const anotherSession = await login(managerEmail);
  const me = await get('/api/me', manager);
  assert.equal(me.statusCode, 200);
  const { id, memberships } = me.json();
  assert.deepEqual(memberships, [{ orgId, name: 'Uno', slug: orgId, role: 'manager', venueIds: [venueId] }]);
  assert.equal((await post('/api/invite', { ...invitation, email: email }, manager)).statusCode, 403);
  assert.equal((await get(`/api/staff?orgId=${orgId}`, manager)).statusCode, 403);
  assert.deepEqual((await get(`/api/staff?orgId=${orgId}`, owner)).json(),
    [{ id, name: 'Gestor', email: managerEmail, venueId }]);
  assert.equal((await post('/api/revoke', { orgId, userId: ownerId }, owner)).statusCode, 403);
  assert.equal((await post('/api/revoke', { orgId, userId: id }, manager)).statusCode, 403);
  assert.equal((await post('/api/revoke', { orgId, userId: id }, owner)).statusCode, 200);
  assert.equal((await get('/api/me', manager)).statusCode, 401);
  assert.equal((await get('/api/me', anotherSession)).statusCode, 401);
  assert.equal((await post('/api/login', { email: managerEmail, password })).statusCode, 401);
  const renewed = await issue();
  assert.equal((await accept(renewed, randomUUID())).statusCode, 400);
  assert.equal((await accept(renewed)).statusCode, 200);
  assert.equal((await get('/api/me', manager)).statusCode, 401);
  assert.equal((await post('/api/logout', {}, owner)).statusCode, 200);
  assert.equal((await get('/api/me', owner)).statusCode, 401);
});
