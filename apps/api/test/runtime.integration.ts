import assert from 'node:assert/strict';
import test from 'node:test';
import { testPool } from './support.ts';

test('runtime sin DDL ni acceso a la base de la aplicación o al historial de migración', async (t) => {
  const pool = await testPool(t);
  await assert.rejects(pool.query('CREATE TABLE no_ddl(id int)'), { code: '42501' });
  await assert.rejects(pool.query('SELECT * FROM frontis_admin.migrations'), { code: '42501' });
  const { rows } = await pool.query(`SELECT current_database() AS db,
    has_database_privilege('frontis_app','connect') AS other,
    has_database_privilege('frontis_h0','connect') AS probe`);
  assert.deepEqual(rows, [{ db: 'frontis_test', other: false, probe: false }]);
});
