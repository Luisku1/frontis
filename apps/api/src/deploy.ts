import { readFileSync, readdirSync } from 'node:fs';
import { text } from 'node:stream/consumers';
import { transaction } from './application/common.ts';
import { createApi } from './http/health.ts';
import { register } from './http/api.ts';
import { createIdentity } from './identity/index.ts';
import { createKeys, deployment, migrateDeployment } from './infrastructure/deployment.ts';

function webOrigin() {
  const origin = process.env.FRONTIS_ORIGIN ?? '';
  const url = new URL(origin);
  if (url.origin !== origin || !(url.protocol === 'https:' ||
    (url.protocol === 'http:' && url.hostname === '127.0.0.1'))) {
    throw new Error('Usa el origen HTTPS de Frontis, sin ruta ni barra final');
  }
  return origin;
}

// Alta única desde stdin en el contenedor. No hay ruta pública de registro ni contraseña de arranque.
async function owner(db: ReturnType<typeof deployment>, origin: string) {
  const {email, password, name, slug} = JSON.parse(await text(process.stdin));
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' || password.length < 8 || password.length > 128 ||
      typeof name !== 'string' || !name.trim() || name.length > 80 ||
      typeof slug !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new Error('Datos inválidos');
  await transaction(db.pool, async client => {
    await client.query('SELECT pg_advisory_xact_lock(45130)');
    if ((await client.query('SELECT FROM organizations LIMIT 1')).rowCount) throw new Error('Negocio ya inicializado');
    const id = await createIdentity(db.pool,db.secret,origin).provision(email,password,name);
    const {rows:[org]} = await client.query('INSERT INTO organizations(name,slug) VALUES ($1,$2) RETURNING id',[name,slug]);
    await client.query("INSERT INTO memberships(org_id,user_id,role) VALUES ($1,$2,'owner')",[org.id,id]);
  });
  console.log('Propietario de Frontis listo');
}

async function serve(db: ReturnType<typeof deployment>, origin: string) {
  const api = createApi(db.verify, undefined, origin.startsWith('https:') ? (_address, hop) => hop === 0 : false);
  register(api,db.pool,db.secret,origin);
  const root = 'apps/web/dist';
  const html = readFileSync(`${root}/index.html`);
  api.addHook('onSend',async (_req,reply,body) => {
    reply.header('x-content-type-options','nosniff').header('referrer-policy','no-referrer')
      .header('x-frame-options','DENY');
    return body;
  });
  for (const path of ['/', '/b/:slug', '/seguimiento', '/invitar', '/estado']) {
    api.get(path, async (_req,reply) => reply.type('text/html; charset=utf-8').send(html));
  }
  for (const file of readdirSync(`${root}/assets`)) {
    if (!/^[\w.-]+\.(?:css|js)$/.test(file)) continue;
    const data = readFileSync(`${root}/assets/${file}`);
    api.get(`/assets/${file}`, async (_req,reply) => reply.header('cache-control','public, max-age=31536000, immutable')
      .type(file.endsWith('.js') ? 'text/javascript' : 'text/css').send(data));
  }
  api.addHook('onClose', async () => db.pool.end());
  process.once('SIGTERM', () => void api.close());
  process.once('SIGINT', () => void api.close());
  await api.listen({port:4107,host:'0.0.0.0'});
}

async function start(mode = 'serve') {
  if (mode === 'keys') return createKeys();
  if (mode === 'migrate') await migrateDeployment();
  const db = deployment();
  try {
    await db.verify();
    if (mode === 'serve') return await serve(db,webOrigin());
    if (mode === 'owner') await owner(db,webOrigin());
    else if (mode !== 'migrate') throw new Error('Modo desconocido');
  } finally {
    if (mode !== 'serve') await db.pool.end();
  }
}

if (import.meta.main) {
  start(process.argv[2]).catch(error => {
    const code = String(error?.code ?? '');
    console.error('No se completó el arranque de Frontis', process.argv[2] ?? 'serve', /^[0-9A-Z_]+$/.test(code) ? code : '');
    process.exit(1);
  });
}
