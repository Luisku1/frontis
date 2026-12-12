import { createApi } from './http/health.ts';
import { connectLocal } from './infrastructure/postgres.ts';

export const apiPort = Number(process.env.FRONTIS_API_PORT ?? 4107);

export async function startApi() {
  const api = createApi(async () => {
    const client = await connectLocal();
    await client.end();
  });
  await api.listen({ port: apiPort, host: '127.0.0.1' });
  return api;
}

if (import.meta.main) await startApi();
