import { readFileSync } from 'node:fs';
import { Client } from 'pg';

export const statePath = '.env.frontis-h0.json';
export const database = 'frontis_h0';
export const port = 55483;

export function parseState(raw: string): { id: string; password: string } {
  let state: { id?: unknown; password?: unknown } | null;
  try {
    state = JSON.parse(raw);
  } catch {
    // El error nativo podría incluir parte del archivo.
    throw new Error('Estado H0 ilegible');
  }
  if (typeof state?.id !== 'string' || typeof state.password !== 'string' ||
      !/^[0-9a-f]{32}$/.test(state.id) || !/^[0-9a-f]{64}$/.test(state.password)) {
    throw new Error('Estado H0 inválido');
  }
  return { id: state.id, password: state.password };
}

export function localState() {
  return parseState(readFileSync(statePath, 'utf8'));
}

// No se acepta una URL ni un destino suministrado por el entorno.
export async function connectLocal(target: 'frontis_h0' | 'frontis_app' | 'frontis_test' = database) {
  const state = localState();
  const client = new Client({
    host: '127.0.0.1', port, database: target, user: database,
    password: state.password, ssl: false, options: '-c search_path=public',
    connectionTimeoutMillis: 2000, statement_timeout: 8000, query_timeout: 10000,
  });
  try {
    await client.connect();
    const result = await client.query(
      "SELECT current_database() = $1 AND current_user = $3 AND current_setting('cluster_name') = $2 AS owned",
      [target, state.id, database],
    );
    if (result.rows[0]?.owned !== true) throw new Error('Destino ajeno a H0');
    return client;
  } catch (error) {
    await client.end();
    throw error;
  }
}
