import { globSync } from 'node:fs';
import { required } from './required.ts';

if (process.argv.length !== 2) {
  console.error('BLOCKED: test:integration requiere la prueba completa, sin filtros.');
  process.exit(2);
}

required(['apps/api/test/postgres.ts', ...globSync('apps/api/test/**/*.integration.ts').sort()]);
