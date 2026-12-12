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

// Solo estos mensajes controlados pueden ir al log de arranque.
export class DeploymentError extends Error {}

export function webOrigin(value = process.env.FRONTIS_ORIGIN ?? '') {
  const url = URL.parse(value);
  if (!url || (value !== url.origin && value !== `${url.origin}/`) ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === '127.0.0.1'))) {
    throw new DeploymentError('FRONTIS_ORIGIN debe ser un origen HTTPS sin ruta o HTTP en 127.0.0.1 para pruebas privadas.');
  }
  return url.origin;
}

function key(name: keyof typeof files, paths = files) {
  const value = readFileSync(paths[name], 'utf8');
  if (!/^[0-9a-f]{64}$/.test(value)) throw new DeploymentError('Clave inválida. Revisa los volúmenes de Frontis.');
  return value;
}

// Volúmenes exclusivos de este Compose. PostgreSQL y la app usan usuarios de SO distintos.
export function createKeys(paths = files) {
  const names = ['admin','app','secret'] as const;
  const existing = names.filter(name => existsSync(paths[name]));
  if (existing.length > 0 && existing.length < names.length) {
    throw new DeploymentError('Faltan claves persistentes. Restaura los volúmenes de claves de la misma instalación.');
  }
  for (const name of names) {
    if (!existing.length) writeFileSync(paths[name], randomBytes(32).toString('hex'),
      {flag:'wx', mode:name === 'admin' ? 0o444 : 0o400});
    key(name, paths);
  }
}

export async function migrateDeployment() {
  const client = new Client({...config, user:'frontis_admin',password:key('admin')});
  await client.connect();
  try {
    await client.query('BEGIN');
    const {rows:[target]} = await client.query(`SELECT current_database()='frontis_app'
      AND current_user='frontis_admin' AND current_setting('cluster_name')='frontis_dokploy' AS ok`);
    if (!target?.ok) throw new DeploymentError('El destino no pertenece al despliegue de Frontis');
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
      AND has_table_privilege('balances','select')
      AND has_table_privilege('session','delete')
      AND NOT EXISTS (
        SELECT FROM unnest(ARRAY['user','account','session','organizations','memberships','venues',
          'staff_invitations','courts','bookings','requests','visit_accounts','attempts','receipts',
          'weekly_series','omissions','payments','activity','operations']) AS t(rel)
        WHERE NOT has_table_privilege(rel,'select') OR NOT has_table_privilege(rel,'insert')
          OR CASE WHEN rel IN ('activity','operations','payments')
            THEN has_table_privilege(rel,'update,delete')
            ELSE NOT has_table_privilege(rel,'update') END
      ) AS ok
      FROM pg_roles WHERE rolname=current_user`);
    if (!role?.ok) throw new DeploymentError('Instancia o permisos de Frontis incorrectos. Revisa la migración.');
  }
  return {pool,verify,secret:key('secret')};
}
