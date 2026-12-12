import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import type { Client } from 'pg';

const path = 'apps/api/migrations';
const migrations = readdirSync(path).filter((name) => /^\d{3}_\w+\.sql$/.test(name)).sort();
if (!migrations.length) throw new Error('Sin migraciones');

// El llamador valida la instancia y mantiene el bloqueo exclusivo y la transacción.
export async function migrateSchema(client: Client, db: 'frontis_app' | 'frontis_test') {
  await client.query(`
    REVOKE CREATE ON SCHEMA public FROM public;
    CREATE SCHEMA IF NOT EXISTS frontis_admin;
    CREATE TABLE IF NOT EXISTS frontis_admin.migrations (name text PRIMARY KEY, digest text NOT NULL);
  `);
  const applied = (await client.query('SELECT * FROM frontis_admin.migrations ORDER BY name')).rows;
  if (applied.length > migrations.length) throw new Error('Faltan migraciones aplicadas');
  for (const [i, name] of migrations.entries()) {
    const sql = readFileSync(`${path}/${name}`, 'utf8').replaceAll('\r\n', '\n');
    const digest = createHash('sha256').update(sql).digest('hex');
    if (applied[i]) {
      if (applied[i].name !== name || applied[i].digest !== digest) throw new Error(`Migración modificada: ${name}`);
      continue;
    }
    await client.query(sql);
    await client.query('INSERT INTO frontis_admin.migrations VALUES ($1,$2)', [name, digest]);
    console.log(db, name);
  }
  await client.query(`GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO ${db};
    GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${db};
    REVOKE DELETE,UPDATE ON activity,operations,payments FROM ${db};`);
  return migrations.length;
}
