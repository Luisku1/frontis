import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { analyze } from './architecture.ts';

test('frontera resuelta por TypeScript con alias, rutas relativas y reexportaciones', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'frontis-imports-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const src = join(root, 'apps/api/src');
  for (const dir of ['domain', 'application', 'http', 'infrastructure']) {
    mkdirSync(join(src, dir), { recursive: true });
  }
  writeFileSync(join(root, 'tsconfig.json'), JSON.stringify({
    compilerOptions: { module: 'NodeNext', paths: { '@api/*': ['./apps/api/src/*'] } },
  }));
  const write = (path: string, code: string) => writeFileSync(join(src, path), code);
  write('http/controller.ts', 'export const x = 1;');
  write('infrastructure/db.ts', 'export const x = 1;');
  write('domain/rule.ts', 'export const x = 1;');
  const allowed = "import { x } from '@api/domain/rule.js';";
  write('application/use.ts', allowed);
  assert.deepEqual(analyze(root).violations, []);
  t.diagnostic('Permitido: application -> domain');
  write('application/use.ts', "import { x } from '@api/http/controller.js';");
  const bad = analyze(root).violations;
  assert.deepEqual(bad, ['apps/api/src/application/use.ts -> apps/api/src/http/controller.ts']);
  t.diagnostic(`Denegado: ${bad[0]}`);
  write('application/use.ts', allowed);
  assert.deepEqual(analyze(root).violations, []);
  t.diagnostic('Import reparado con la misma regla');
  write('index.ts', "export * from './http/controller.js';");
  write('domain/rule.ts', "export * from '../index.js';");
  assert.ok(analyze(root).violations.includes('apps/api/src/domain/rule.ts -> apps/api/src/http/controller.ts'));
  write('domain/rule.ts', "import('@api/infrastructure/db.js');");
  assert.deepEqual(analyze(root).violations, ['apps/api/src/domain/rule.ts -> apps/api/src/infrastructure/db.ts']);
  write('domain/rule.ts', "import type {X} from '@api/missing.js';");
  assert.throws(() => analyze(root), /sin resolver/);
});
