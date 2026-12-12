import { createApi } from './http/health.ts';
import { existsSync } from 'node:fs';
import { runtime } from './infrastructure/runtime.ts';
import { register } from './http/api.ts';

export const apiPort = Number(process.env.FRONTIS_API_PORT ?? 4107);

export async function startApi() {
  const db = existsSync('.env.frontis_app.json') ? runtime() : null;
  const api = createApi(async () => {
    if (!db) throw new Error('Base sin iniciar');
    await db.verify();
  });
  if (db) {
    await db.verify();
    register(api, db.pool, db.secret, `http://127.0.0.1:${Number(process.env.FRONTIS_WEB_PORT ?? 5107)}`);
    api.addHook('onClose', async () => db.pool.end());
  }
  await api.listen({ port: apiPort, host: '127.0.0.1' });
  return api;
}

if (import.meta.main) await startApi();
