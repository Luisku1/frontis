import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { createIdentity } from '../identity/index.ts';
import { agenda, command } from '../application/operations.ts';
import { published, requestSlot, track } from '../application/requests.ts';
import { Problem, ensure, type Input, uuid } from '../domain/rules.ts';

export function register(api: FastifyInstance, pool: Pool, secret: string, origin: string) {
  const auth = createIdentity(pool,secret,origin);
  let windowStart = Date.now();
  const attempts = new Map<string,number>();
  api.addHook('onRequest', async (req) => {
    const path = req.routeOptions.url ?? '';
    if (!path.startsWith('/api/')) return;
    if (req.method === 'POST') {
      ensure(req.headers.origin === origin, 'Origen no autorizado.',403);
      ensure(req.headers['content-type']?.split(';')[0] === 'application/json', 'Envía JSON.',415);
    }
    if (/^\/api\/(login|accept|public|track)/.test(path)) {
      if (Date.now() - windowStart > 60000) {
        attempts.clear();
        windowStart = Date.now();
      }
      const key = req.ip + req.method + path;
      const count = (attempts.get(key) ?? 0) + 1;
      attempts.set(key,count);
      ensure(count <= (req.method === 'GET' ? 150 : 40), 'Demasiadas consultas. Intenta en un minuto.',429);
    }
  });
  api.setErrorHandler((error,req,reply) => {
    if (error instanceof Problem) return reply.code(error.status).send({error:error.message, code:error.code});
    const failure = error as {code?:string;cause?:{code?:string};statusCode?:number};
    const code = failure.cause?.code ?? failure.code;
    if (code === '23P01') return reply.code(409).send({error:'El horario ya está ocupado.',code:'OCCUPIED'});
    if (code === '23505') return reply.code(409).send({error:'Ya existe ese registro.',code:'DUPLICATE'});
    if (failure.statusCode === 400 || failure.statusCode === 413) return reply.code(400).send({error:'Solicitud inválida.'});
    req.log.error({code:code ?? 'UNKNOWN'},'Operación no completada');
    return reply.code(500).send({error:'No pudimos comprobar el resultado. Reintenta la misma operación.'});
  });
  auth.register(api);
  api.get('/api/public/:slug',async req => published(pool,(req.params as {slug:string}).slug,(req.query as {date:string}).date));
  api.post('/api/public/:slug',async req => requestSlot(pool,secret,(req.params as {slug:string}).slug,
    uuid(req.headers['idempotency-key']),req.body as Input));
  api.post('/api/track',async req => track(pool,(req.body as {token:string})?.token));
  async function actor(req: FastifyRequest) {
    const id = await auth.userId(req);
    ensure(id,'Inicia sesión para continuar.',401);
    return id;
  }
  api.get('/api/agenda',async req => agenda(pool,await actor(req),req.query as Input));
  api.post('/api/command',async req => {
    const user = await actor(req);
    ensure(req.body && typeof req.body === 'object','Datos inválidos.');
    return command(pool,user,uuid(req.headers['idempotency-key']),req.body as Input);
  });
}
