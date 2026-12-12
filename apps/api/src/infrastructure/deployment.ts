import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Client, Pool } from 'pg';
import { migrateSchema } from './migrations.ts';

const config = {
  host:'frontis-db', port:5432, database:'frontis_app',
  options:'-c search_path=public -c timezone=UTC',
  connectionTimeoutMillis:5000, statement_timeout:15000,
};
const files = {admin:'/keys/admin/postgres',app:'/keys/app/database',secret:'/keys/app/session'};

function key(name: keyof typeof files) {
  const value = readFileSync(files[name], 'utf8');
  if (!/^[0-9a-f]{64}$/.test(value)) throw new Error('Clave de despliegue inválida');
  return value;
}

// Volúmenes exclusivos de este Compose. PostgreSQL y la app usan usuarios de SO distintos.
export function createKeys() {
  for (const name of ['admin','app','secret'] as const) {
    if (!existsSync(files[name])) writeFileSync(files[name], randomBytes(32).toString('hex'),
      {flag:'wx', mode:name === 'admin' ? 0o444 : 0o400});
    key(name);
  }
}

export async function migrateDeployment() {
  const client = new Client({...config, user:'frontis_admin',password:key('admin')});
  await client.connect();
  try {
    await client.query('BEGIN');
    const {rows:[target]} = await client.query(`SELECT current_database()='frontis_app'
      AND current_user='frontis_admin' AND current_setting('cluster_name')='frontis_dokploy' AS ok`);
    if (!target?.ok) throw new Error('El destino no pertenece al despliegue de Frontis');
    await client.query('SELECT pg_advisory_xact_lock(45129)');
    if (!(await client.query("SELECT FROM pg_roles WHERE rolname='frontis_app'")).rowCount) {
      await client.query(`CREATE ROLE frontis_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '${key('app')}'`);
    }
    await client.query('REVOKE ALL ON DATABASE frontis_app FROM public; GRANT CONNECT ON DATABASE frontis_app TO frontis_app');
    await migrateSchema(client,'frontis_app');
    await client.query('COMMIT');
  } finally {
    await client.end();
  }
}

export function deployment() {
  const pool = new Pool({...config, user:'frontis_app',password:key('app')});
  pool.on('error', () => console.error('PostgreSQL desconectado'));
  async function verify() {
    const {rows:[role]} = await pool.query(`SELECT current_database()='frontis_app' AND current_user='frontis_app'
      AND current_setting('cluster_name')='frontis_dokploy'
      AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
      AND NOT has_schema_privilege('public','create')
      AND NOT has_schema_privilege('frontis_admin','usage')
      AND has_table_privilege('organizations','select')
      AND NOT has_table_privilege('payments','update,delete') AS ok
      FROM pg_roles WHERE rolname=current_user`);
    if (!role?.ok) throw new Error('Instancia o permisos de Frontis incorrectos');
  }
  return {pool,verify,secret:key('secret')};
}
