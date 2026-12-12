import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { connectLocal, database, localState, port, statePath } from '../apps/api/src/infrastructure/postgres.ts';

// PostgreSQL 16.15 Alpine. Sin volumen persistente ni credenciales de negocio.
const image = 'postgres@sha256:aa6cb33cf4c19c765cefcf48d96176258800870a9a1e930ad126200f9d825139';
const name = 'frontis-h0-pg';
const label = 'frontis.h0';
const binding = `127.0.0.1:${port}`;

function docker(...args: string[]) {
  return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
}

export function requireLocal(endpoint: string) {
  if (!endpoint.startsWith('unix:///') && !endpoint.startsWith('npipe:////./pipe/')) {
    throw new Error('H0 requiere Docker local');
  }
}

export function ownedContainer(info: string, owner: string) {
  const [id, ...fields] = info.split(' ');
  if (!id || !/^[a-f0-9]{64}$/.test(id) || fields.join(' ') !== `/${name} ${owner} ${image} ${binding}`) {
    throw new Error('Destino Docker ajeno a H0. No se detuvo ningún recurso.');
  }
  return id;
}

async function main(action: string | undefined) {
  const context = docker('context', 'show');
  requireLocal(docker('context', 'inspect', context, '--format', '{{.Endpoints.docker.Host}}'));
  const target = ['--context', context];
  if (action === 'down') {
    const { id } = localState();
    const format = '{{.Id}} {{.Name}} {{index .Config.Labels "frontis.h0"}} {{.Config.Image}} ' +
      '{{with (index .HostConfig.PortBindings "5432/tcp")}}{{(index . 0).HostIp}}:{{(index . 0).HostPort}}{{end}}';
    const info = docker(...target, 'container', 'inspect', '--format', format, name);
    const container = ownedContainer(info, id);
    docker(...target, 'stop', container);
    unlinkSync(statePath);
    for (const db of ['frontis_app', 'frontis_test']) rmSync(`.env.${db}.json`, { force: true });
    console.log('PostgreSQL H0 detenido (--rm, tmpfs).');
    return;
  }
  if (action !== 'up') throw new Error('Usa db:up o db:down');
  const id = randomBytes(16).toString('hex');
  const password = randomBytes(32).toString('hex');
  writeFileSync(statePath, JSON.stringify({ id, password }), { flag: 'wx', mode: 0o600 });
  try {
    execFileSync('docker', [...target, 'run', '--detach', '--rm', '--name', name,
      '--label', `${label}=${id}`, '--publish', `${binding}:5432`,
      '--tmpfs', '/var/lib/postgresql/data:rw,size=256m',
      '-e', 'POSTGRES_PASSWORD', '-e', `POSTGRES_USER=${database}`, '-e', `POSTGRES_DB=${database}`,
      image, '-c', `cluster_name=${id}`],
      { env: { ...process.env, POSTGRES_PASSWORD: password }, stdio: ['ignore', 'pipe', 'inherit'] });
  } catch (error) {
    unlinkSync(statePath);
    throw error;
  }
  for (let attempt = 0; attempt < 40; attempt++) {
    const client = await connectLocal().catch(() => null);
    if (client) {
      await client.end();
      console.log(`PostgreSQL H0 listo en ${binding}`);
      return;
    }
    await delay(500);
  }
  throw new Error('PostgreSQL H0 no responde. Comprueba Docker y ejecuta npm run db:down.');
}

if (import.meta.main) {
  main(process.argv[2]).catch((error) => {
    console.error('BLOCKED:', error.message);
    process.exitCode = 1;
  });
}
