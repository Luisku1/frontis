import { globSync } from 'node:fs';
import { required } from './required.ts';

const business = process.argv.length === 3 && process.argv[2] === '--business';
if (!business && process.argv.length !== 2) {
  console.error('BLOCKED: test:integration requiere la prueba completa, sin filtros.');
  process.exit(2);
}

const suites = globSync('apps/api/test/**/*.integration.ts').sort();
if (business && !suites.length) {
  console.error('BLOCKED: falta integración funcional. La sonda H0 es insuficiente.');
  process.exit(2);
}
required(['apps/api/test/postgres.ts', ...suites]);
