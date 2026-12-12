import { run } from 'node:test';
import { spec } from 'node:test/reporters';

if (process.argv.length !== 2) {
  console.error('BLOCKED: test:integration requiere la prueba completa, sin filtros.');
  process.exit(2);
}

// Node 24 también emite test:pass para la propia ruta de un archivo vacío.
process.exitCode = 1;
const results = run({ files: ['apps/api/test/postgres.ts'], isolation: 'none' });
let executed = false;
results.on('test:pass', ({ name, details, skip, todo }) => {
  if (details.type === 'test' && !skip && !todo && name.replaceAll('\\', '/') !== 'apps/api/test/postgres.ts') {
    executed = true;
  }
});
results.on('test:summary', ({ success, counts }) => {
  if (success && executed && counts.passed > 0 && !counts.skipped && !counts.todo) {
    process.exitCode = 0;
  } else if (success) {
    console.error('BLOCKED: integración vacía o con casos omitidos.');
    process.exitCode = 2;
  }
});
results.compose(spec).pipe(process.stdout);
