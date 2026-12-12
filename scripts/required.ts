import { resolve } from 'node:path';
import { run } from 'node:test';
import { spec } from 'node:test/reporters';

// En Node 24 un archivo vacío también genera test:pass con su ruta como nombre.
export function required(files: string[]) {
  if (!files.length) throw new Error('BLOCKED: sin archivos de prueba');
  process.exitCode = 1;
  const pending = new Set(files.map((file) => resolve(file)));
  const results = run({ files, isolation: 'none', concurrency: 1 });
  results.on('test:pass', ({ name, file, details, skip, todo }) => {
    if (file && details.type === 'test' && !skip && !todo && resolve(name) !== resolve(file)) {
      pending.delete(resolve(file));
    }
  });
  results.on('test:summary', ({ success, counts }) => {
    if (success && !pending.size && counts.passed && !counts.skipped && !counts.todo) {
      process.exitCode = 0;
    } else if (success) {
      console.error('BLOCKED: suites vacías o casos omitidos.', [...pending]);
      process.exitCode = 2;
    }
  });
  results.compose(spec).pipe(process.stdout);
}
