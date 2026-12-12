import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyServerOptions, LogController } from 'fastify';

export function createApi(probe: () => Promise<void>, logger: FastifyServerOptions['logger'] = { base: null },
  trustProxy: FastifyServerOptions['trustProxy'] = false) {
  const api = Fastify({
    logger, trustProxy, logController: new LogController({ disableRequestLogging: true }),
    requestIdHeader: false, genReqId: () => randomUUID(),
  });
  api.addHook('onRequest', async (request, reply) => {
    reply.header('x-request-id', request.id).header('cache-control', 'no-store');
  });
  api.addHook('onResponse', async (request, reply) => {
    const fields = { route: request.routeOptions.url, status: reply.statusCode };
    if (reply.statusCode === 503) request.log.warn(fields, 'PostgreSQL H0 no disponible');
    else request.log.info(fields, 'respuesta');
  });
  api.get('/health', async () => ({ status: 'ok' }));
  api.get('/ready', async (_request, reply) => {
    try {
      await probe();
      return { status: 'ready' };
    } catch {
      return reply.code(503).send({ status: 'unavailable' });
    }
  });
  return api;
}
