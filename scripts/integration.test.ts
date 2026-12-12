import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

test('integración obligatoria distingue éxito, fallo, cero casos, filtro y omisión', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'frontis-integration-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'apps/api/test'), { recursive: true });
  const check = (body: string, ...args: string[]) => {
    writeFileSync(join(cwd, 'apps/api/test/postgres.ts'), `import test from 'node:test';\n${body}`);
    const result = spawnSync(process.execPath, [resolve('scripts/integration.ts'), ...args], {
      cwd, encoding: 'utf8', env: { ...process.env, NODE_TEST_CONTEXT: undefined },
    });
    assert.ifError(result.error);
    return result.status;
  };
  assert.equal(check("test('ok', () => {})"), 0);
  assert.equal(check("test('fail', () => { throw Error() })"), 1);
  assert.equal(check(''), 2);
  assert.equal(check("test.skip('skip', () => {})"), 2);
  assert.equal(check("test('ok', () => {})", '--test-name-pattern=NO_MATCH_H0'), 2);
  assert.equal(check("test('ok', () => {})", '--business'), 2);
  for (const [suite, expected] of [
    ['', 2], ["test.skip('skip', () => {})", 2], ["test.todo('pendiente')", 2],
    ["test('nueva', () => { throw Error() })", 1], ["test('nueva', () => {})", 0],
  ] as const) {
    writeFileSync(join(cwd, 'apps/api/test/new.integration.ts'), `import test from 'node:test';\n${suite}`);
    assert.equal(check("test('ok', () => {})"), expected);
    assert.equal(check("test('ok', () => {})", '--business'), expected);
  }
});
