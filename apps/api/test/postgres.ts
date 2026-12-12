import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { connectLocal } from '../src/infrastructure/postgres.ts';

// Nombres exclusivos de la sonda. Nunca adoptar objetos preexistentes.
const up = `
  BEGIN;
  CREATE EXTENSION btree_gist;
  CREATE TABLE h0_probe (
    bucket integer NOT NULL,
    lo timestamptz NOT NULL,
    hi timestamptz NOT NULL CHECK (hi > lo),
    EXCLUDE USING gist (bucket WITH =, tstzrange(lo, hi, '[)') WITH &&)
  );
  COMMIT;`;
const down = 'BEGIN; DROP TABLE h0_probe; DROP EXTENSION btree_gist; COMMIT;';
const insert = 'INSERT INTO h0_probe VALUES ($1, $2, $3)';
const start = '2000-01-01T10:00Z';
const end = '2000-01-01T11:00Z';

test('PostgreSQL H0 · migración, exclusión concurrente y reversión', async () => {
  const a = await connectLocal().catch(() => {
    throw new Error('BLOCKED: se requiere PostgreSQL H0. Ejecuta npm run db:up desde la raíz.');
  });
  try {
    const b = await connectLocal();
    try {
      const pidA = (await a.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      const pidB = (await b.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      assert.notEqual(pidA, pidB);
      await a.query(up);
      try {
        await a.query('BEGIN');
        await a.query(insert, [1, start, end]);
        // Capturar también un fallo de la aserción mientras se observa el bloqueo.
        const conflict = Promise.allSettled([assert.rejects(
          b.query(insert, [1, '2000-01-01T10:30Z', '2000-01-01T11:30Z']),
          { code: '23P01' },
        )]);
        // Observar la espera antes del COMMIT, sin asumir que dormir implica concurrencia.
        try {
          for (let n = 0; ; n++) {
            const blocked = await a.query('SELECT $1 = ANY(pg_blocking_pids($2)) AS waiting', [pidA, pidB]);
            if (blocked.rows[0].waiting) break;
            assert.ok(n < 100, 'no se observó la espera de B por A');
            await delay(20);
          }
          await a.query('COMMIT');
        } finally {
          await a.query('ROLLBACK');
          const [outcome] = await conflict;
          if (outcome.status === 'rejected') throw outcome.reason;
        }
        assert.equal((await b.query('SELECT * FROM h0_probe')).rowCount, 1);
        console.log(`PID ${pidB} esperó a ${pidA}. Un único registro, conflicto 23P01.`);
        await b.query(insert, [1, end, '2000-01-01T12:00Z']);
        await b.query(insert, [2, start, end]);
        await assert.rejects(b.query(insert, [3, end, end]), { code: '23514' });
        await b.query('BEGIN');
        await b.query(insert, [3, start, end]);
        await b.query('ROLLBACK');
        assert.equal((await a.query('SELECT * FROM h0_probe')).rowCount, 3);
        console.log('Contiguo y grupo distinto admitidos, intervalo vacío rechazado, inserción revertida.');
      } finally {
        await b.query('ROLLBACK');
        await a.query('ROLLBACK');
        await a.query(down);
      }
      const probe = await b.query(`
        SELECT to_regclass('h0_probe') IS NULL AND
          NOT EXISTS (SELECT FROM pg_extension WHERE extname = 'btree_gist') AS clean`);
      assert.equal(probe.rows[0].clean, true);
      console.log('Migración revertida y ausencia de tabla y extensión verificada.');
    } finally {
      await b.end();
    }
  } finally {
    await a.end();
  }
});
