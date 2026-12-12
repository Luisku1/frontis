import type { TestContext } from 'node:test';
import { runtime } from '../src/infrastructure/runtime.ts';

export async function testPool(t: TestContext) {
  const db = runtime('frontis_test');
  t.after(() => db.pool.end());
  await db.verify();
  return db.pool;
}
