import assert from 'node:assert/strict';
import test from 'node:test';
import { parseState } from '../apps/api/src/infrastructure/postgres.ts';
import { ownedContainer, requireLocal } from './db.ts';

test('un estado local inválido no se reproduce en el error', () => {
  assert.throws(() => parseState('MARCADOR_SINTETICO_INVALIDO'), { message: 'Estado H0 ilegible' });
  assert.throws(() => parseState('null'), { message: 'Estado H0 inválido' });
});

test('limpieza solo por ID completo del contenedor local propio', () => {
  requireLocal('unix:///var/run/docker.sock');
  requireLocal('npipe:////./pipe/dockerDesktopLinuxEngine');
  assert.throws(() => requireLocal('ssh://remote'), /local/);
  assert.throws(() => requireLocal('tcp://remote:2375'), /local/);
  const id = 'a'.repeat(64);
  const image = 'postgres@sha256:aa6cb33cf4c19c765cefcf48d96176258800870a9a1e930ad126200f9d825139';
  const info = `${id} /frontis-h0-pg own ${image} 127.0.0.1:55483`;
  assert.equal(ownedContainer(info, 'own'), id);
  for (const field of info.split(' ')) {
    assert.throws(() => ownedContainer(info.replace(field, 'foreign'), 'own'), /ajeno/);
  }
});
