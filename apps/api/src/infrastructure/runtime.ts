import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { parseState, port } from './postgres.ts';

export function runtime(database: 'frontis_app' | 'frontis_test' = 'frontis_app') {
  const { id, password } = parseState(readFileSync(`.env.${database}.json`, 'utf8'));
  const pool = new Pool({
    host: '127.0.0.1', port, database, user: database, password,
    ssl: false, connectionTimeoutMillis: 2500, statement_timeout: 15000,
    options: '-c search_path=public -c timezone=UTC',
  });
  pool.on('error', () => console.error('PostgreSQL desconectado'));
  async function verify() {
    const { rows } = await pool.query(`SELECT current_database()=$1 AND current_user=$1
      AND current_setting('cluster_name')=$2 AND NOT rolsuper AND NOT rolcreatedb
      AND NOT has_schema_privilege('public','create') AS owned
      FROM pg_roles WHERE rolname=current_user`, [database, id]);
    if (!rows[0]?.owned) throw new Error('Instancia o privilegios de ejecución incorrectos');
  }
  return { pool, verify, secret: createHmac('sha256', password).update('frontis/session').digest('hex') };
}
