import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createKeys, DeploymentError, webOrigin } from '../src/infrastructure/deployment.ts';

test('el origen de Frontis solo acepta HTTPS o la dirección privada de pruebas', () => {
  assert.equal(webOrigin('https://frontis.example/'),'https://frontis.example');
  assert.equal(webOrigin('http://127.0.0.1:15107'),'http://127.0.0.1:15107');
  for (const input of ['', 'http://frontis.example', 'https://frontis.example/app',
    'https://frontis.example?query', 'https://user@frontis.example','https://frontis.example/#login']) {
    assert.throws(() => webOrigin(input), DeploymentError);
  }
});

test('el arranque conserva las claves y rechaza volúmenes incompletos o dañados', t => {
  const dir = mkdtempSync(join(tmpdir(),'frontis-deployment-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const files = {admin:join(dir,'admin'),app:join(dir,'app'),secret:join(dir,'secret')};
  createKeys(files);
  const keys = () => Object.values(files).map(file => readFileSync(file,'utf8'));
  const initial = keys();
  assert.equal(new Set(initial).size,3);
  createKeys(files);
  assert.deepEqual(keys(),initial);
  unlinkSync(files.secret);
  assert.throws(() => createKeys(files), DeploymentError);
  assert.equal(existsSync(files.secret),false);
  writeFileSync(files.secret,'truncada');
  assert.throws(() => createKeys(files), DeploymentError);
});
