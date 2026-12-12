import { globSync } from 'node:fs';
import { required } from './required.ts';

if (process.argv.length !== 2) process.exit(2);
required(globSync(['apps/*/{src,test}/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts']).sort());
