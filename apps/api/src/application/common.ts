import { createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { ensure, type Input, uuid } from '../domain/rules.ts';

export type Tx = PoolClient;
export type Actor = { org: string; user: string; venue: string | null; owner: boolean };
export type Result = { id: string; [key: string]: unknown };

export async function transaction<T>(pool: Pool, fn: (client: Tx) => Promise<T>) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const data = await fn(db);
    await db.query('COMMIT');
    return data;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

export async function member(db: Tx, user: string, org: string): Promise<Actor> {
  const { rows: [m] } = await db.query('SELECT role,venue_id FROM memberships WHERE user_id=$1 AND org_id=$2 FOR SHARE', [user,org]);
  ensure(m, 'Sin acceso a este negocio.', 403);
  return { user, org, venue: m.venue_id, owner: m.role === 'owner' };
}
export function owner(actor: Actor) {
  ensure(actor.owner, 'Se necesita autorización del propietario.', 403);
}
export function current(version: unknown, expected: number) {
  ensure(version === expected, 'La información cambió. Actualiza y vuelve a intentar.', 409, 'STALE');
}

export async function once(db: Tx, actor: string, org: string, key: string, input: Input, perform: () => Promise<Result>): Promise<Result> {
  uuid(key);
  const signature = createHash('sha256').update(JSON.stringify(input, Object.keys(input).sort())).digest('hex');
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [actor + key]);
  const { rows: [prior] } = await db.query('SELECT * FROM operations WHERE actor=$1 AND key=$2', [actor,key]);
  if (prior) {
    ensure(prior.signature === signature && prior.org_id === org, 'La clave de reintento pertenece a otra operación.', 409, 'DUPLICATE');
    return prior.result;
  }
  const result = await perform();
  await db.query('INSERT INTO operations (actor,key,org_id,signature,result) VALUES ($1,$2,$3,$4,$5)', [actor,key,org,signature,result]);
  return result;
}

export async function audit(db: Tx, actor: Actor, id: string, action: string, reason = '', before?: unknown) {
  await db.query('INSERT INTO activity (org_id, resource, actor, action, reason, previous) VALUES ($1,$2,$3,$4,$5,$6)',
    [actor.org,id,actor.user,action,reason,before ?? null]);
}
