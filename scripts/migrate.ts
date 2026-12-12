import { createHmac } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { migrateSchema } from '../apps/api/src/infrastructure/migrations.ts';
import { connectLocal, localState } from '../apps/api/src/infrastructure/postgres.ts';
import { runtime } from '../apps/api/src/infrastructure/runtime.ts';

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
    let count: number;
    try {
      await client.query('BEGIN');
      count = await migrateSchema(client, db);
      await client.query('COMMIT');
    } finally {
      await client.end();
    }
    writeFileSync(`.env.${db}.json`, JSON.stringify({ id, password: key }), { mode: 0o600 });
    const app = runtime(db);
    try {
      await app.verify();
      console.log(db, 'rol limitado, migraciones verificadas', count);
    } finally {
      await app.pool.end();
    }
  }
} finally {
  await admin.end();
}
