import { betterAuth } from 'better-auth';
import { isAPIError } from 'better-auth/api';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { membershipStore } from './memberships.ts';

const text = (value: unknown) => typeof value === 'string' ? value : '';
const emailOf = (value: unknown) => text(value).trim().toLowerCase();
const uuid = (value: string) => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
const fields = (request: FastifyRequest) => (request.body ?? {}) as Record<string, unknown>;
const cookies = (request: FastifyRequest) => new Headers({ cookie: request.headers.cookie ?? '' });
const denied = (reply: FastifyReply) => reply.code(403).send({ error: 'No puedes realizar esta operación.' });
const expired = (reply: FastifyReply) => reply.code(401).send({ error: 'Inicia sesión para continuar.' });

export function createIdentity(pool: Pool, secret: string, origin: string) {
  const auth = betterAuth({
    database: pool, baseURL: origin, secret,
    trustedOrigins: [origin],
    emailAndPassword: { enabled: true, autoSignIn: false },
    session: { cookieCache: { enabled: false }, disableSessionRefresh: true },
    advanced: { cookiePrefix: 'frontis', defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' } },
    logger: { disabled: true }, telemetry: { enabled: false },
  });
  const store = membershipStore(pool);

  async function userId(request: FastifyRequest) {
    const session = await auth.api.getSession({ headers: cookies(request) });
    return session?.user.id ?? null;
  }

  // Solo fixtures internos e invitaciones. No montar auth.handler ni exponer signup.
  async function provision(email: string, password: string, name: string) {
    const body = { email: emailOf(email), password };
    await auth.api.signUpEmail({ body: { ...body, name } });
    // Con autoSignIn deshabilitado Better Auth puede devolver una identidad sintética
    // para un correo existente. Exigir su contraseña y descartar la sesión de prueba.
    const { user, token } = await auth.api.signInEmail({ body });
    await pool.query('DELETE FROM "session" WHERE token = $1 AND "userId" = $2', [token, user.id]);
    return user.id;
  }

  function register(api: FastifyInstance) {
    api.post('/api/login', async (request, reply) => {
      const body = fields(request);
      const email = emailOf(body.email);
      const password = text(body.password);
      const invalid = () => reply.code(401).send({ error: 'No se pudo iniciar sesión con esos datos.' });
      if (!email || email.length > 254 || !password || password.length > 128) return invalid();
      try {
        const { headers, response } = await auth.api.signInEmail({
          body: { email, password }, returnHeaders: true,
        });
        if (!(await store.memberships(response.user.id)).length) {
          await pool.query('DELETE FROM "session" WHERE token = $1', [response.token]);
          return invalid();
        }
        reply.header('set-cookie', headers.getSetCookie());
        return { ok: true };
      } catch (error) {
        if (isAPIError(error) && error.statusCode < 500) return invalid();
        throw error;
      }
    });

    api.post('/api/logout', async (request, reply) => {
      const result = await auth.api.signOut({ headers: cookies(request), asResponse: true });
      if (!result.ok || await userId(request)) {
        return reply.code(503).send({ error: 'No se pudo verificar el cierre de sesión.' });
      }
      reply.header('set-cookie', result.headers.getSetCookie());
      return { ok: true };
    });

    api.get('/api/me', async (request, reply) => {
      const session = await auth.api.getSession({ headers: cookies(request) });
      if (!session) return expired(reply);
      const { id, name, email } = session.user;
      const memberships = await store.memberships(id);
      if (!memberships.length) return expired(reply);
      return { id, name, email, memberships };
    });

    api.get('/api/staff', async (request, reply) => {
      const actor = await userId(request);
      if (!actor) return expired(reply);
      const orgId = text((request.query as Record<string, unknown>).orgId);
      if (!uuid(orgId)) return denied(reply);
      return (await store.staff(actor, orgId)) ?? denied(reply);
    });

    api.post('/api/invite', async (request, reply) => {
      const actor = await userId(request);
      if (!actor) return expired(reply);
      const body = fields(request);
      const email = emailOf(body.email);
      const orgId = text(body.orgId);
      const venueId = text(body.venueId);
      if (!uuid(orgId) || !uuid(venueId)) return denied(reply);
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return reply.code(400).send({ error: 'Escribe un correo válido.' });
      }
      const token = await store.invite(actor, orgId, venueId, email);
      return token ? { token } : denied(reply);
    });

    api.post('/api/accept', async (request, reply) => {
      const body = fields(request);
      const token = text(body.token);
      const name = text(body.name).trim();
      const password = text(body.password);
      const invalid = () => reply.code(400).send({ error: 'Comprueba la invitación, el nombre y la contraseña.' });
      if (!name || name.length > 100 || password.length < 8 || password.length > 128 || token.length !== 43) {
        return invalid();
      }
      const email = await store.invitedEmail(token);
      if (!email) return invalid();
      try {
        const id = await provision(email, password, name);
        return await store.accept(token, id) ? { ok: true } : invalid();
      } catch (error) {
        if (isAPIError(error) && error.statusCode < 500) return invalid();
        throw error;
      }
    });

    api.post('/api/revoke', async (request, reply) => {
      const actor = await userId(request);
      if (!actor) return expired(reply);
      const body = fields(request);
      const orgId = text(body.orgId);
      const id = text(body.userId);
      if (!uuid(orgId) || !id) return denied(reply);
      return await store.revoke(actor, orgId, id) ? { ok: true } : denied(reply);
    });
  }

  return { register, userId, provision };
}
