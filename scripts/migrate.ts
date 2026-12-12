import { createHash, createHmac } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { connectLocal, localState } from '../apps/api/src/infrastructure/postgres.ts';
import { runtime } from '../apps/api/src/infrastructure/runtime.ts';

const path = 'apps/api/migrations';
const migrations = readdirSync(path).filter((name) => /^\d{3}_\w+\.sql$/.test(name)).sort();
if (!migrations.length) throw new Error('Sin migraciones');
const { id, password } = localState();
const admin = await connectLocal();
try {
  await admin.query('SELECT pg_advisory_lock(45129)');
  await admin.query('REVOKE CONNECT ON DATABASE frontis_h0 FROM public');
  for (const db of ['frontis_app', 'frontis_test'] as const) {
    const key = createHmac('sha256', password).update(db).digest('hex');
    // Únicamente nombres constantes y material aleatorio hexadecimal de este contenedor.
    if (!(await admin.query('SELECT FROM pg_roles WHERE rolname=$1', [db])).rowCount) {
      await admin.query(`CREATE ROLE ${db} LOGIN PASSWORD '${key}'`);
    }
    if (!(await admin.query('SELECT FROM pg_database WHERE datname=$1', [db])).rowCount) {
      await admin.query(`CREATE DATABASE ${db}`);
    }
    await admin.query(`REVOKE ALL ON DATABASE ${db} FROM public; GRANT CONNECT ON DATABASE ${db} TO ${db}`);
    const client = await connectLocal(db);
    try {
      await client.query(`BEGIN;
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
        REVOKE DELETE,UPDATE ON activity,operations,payments FROM ${db}; COMMIT`);
    } finally {
      await client.end();
    }
    writeFileSync(`.env.${db}.json`, JSON.stringify({ id, password: key }), { mode: 0o600 });
    const app = runtime(db);
    try {
      await app.verify();
      console.log(db, 'rol limitado, migraciones verificadas', migrations.length);
    } finally {
      await app.pool.end();
    }
  }
} finally {
  await admin.end();
}
