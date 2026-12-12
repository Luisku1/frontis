import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkDocs } from './check-docs.mjs';

test('checks local targets, ignores remote links and code, and reports missing or escaping paths', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'frontis-docs-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'docs'));
  writeFileSync(join(root, 'docs', 'contract.md'), '# Contract\n');
  writeFileSync(join(root, 'README.md'), [
    '[contract](docs/contract.md#rule)',
    '[external](https://example.com/missing)',
    '[anchor](#heading)',
    '`[code](nope.md)`',
    '```md', '[example](not-a-file.md)', '```',
    '[broken](docs/missing.md)',
    '[outside](../outside.md)',
    '[bad](%ZZ)',
  ].join('\n'));
  const result = checkDocs(root, ['README.md', 'docs/contract.md', 'README.md']);
  assert.equal(result.checked, 4);
  assert.deepEqual(result.issues.map(({ line, href }) => [line, href]), [
    [8, 'docs/missing.md'], [9, '../outside.md'], [10, '%ZZ'],
  ]);
});
