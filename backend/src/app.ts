import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import fastifyJwt from '@fastify/jwt';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import type { Config } from './config.js';
import type { Db } from './db/client.js';
import { HttpError, registerErrorHandler } from './errors.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { publicRoutes } from './routes/public.js';
import { webhookRoutes } from './routes/webhooks.js';
import type { Clock, EmailSender, MercadoPagoGateway, OwnerNotifier } from './integrations/types.js';

export interface AppDeps {
  db: Db;
  config: Config;
  mp: MercadoPagoGateway;
  owner: OwnerNotifier;
  email: EmailSender;
  clock: Clock;
  /** Si el aviso al dueño es real (Telegram). Por defecto `true`; el servidor lo informa según la config. */
  telegramConfigured?: boolean;
}

declare module 'fastify' {
  interface FastifyInstance {
    requireAdmin: (req: FastifyRequest) => Promise<void>;
  }
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { config } = deps;
  // trustProxy numérico: solo se confía en N saltos de proxy, así el cliente no puede
  // falsificar su IP con X-Forwarded-For para evitar los límites de pedidos.
  const app = Fastify({
    trustProxy: config.trustProxy > 0 ? (_addr: string, hop: number) => hop < config.trustProxy : false,
    logger: { level: config.logLevel },
  });

  // Un cuerpo JSON vacío es `undefined` (no 400); el resto se parsea normal.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const text = typeof body === 'string' ? body : body.toString('utf8');
    if (text.trim() === '') return done(null, undefined);
    try {
      done(null, JSON.parse(text));
    } catch {
      const err = Object.assign(new Error('JSON inválido'), { statusCode: 400 });
      done(err, undefined);
    }
  });

  registerErrorHandler(app);
  await app.register(rateLimit, { global: false });
  await app.register(fastifyJwt, { secret: config.jwtSecret });

  // preHandler de las rutas /api/admin/*: sin JWT válido, 401 'Sesión vencida'.
  app.decorate('requireAdmin', async (req: FastifyRequest) => {
    try {
      await req.jwtVerify();
    } catch {
      throw new HttpError(401, 'Sesión vencida');
    }
  });

  await app.register(
    async (api) => {
      api.get('/health', async () => ({ ok: true }));
      await api.register(authRoutes, { db: deps.db });
      await api.register(adminRoutes, {
        db: deps.db,
        clock: deps.clock,
        owner: deps.owner,
        telegramConfigured: deps.telegramConfigured ?? true,
        timezone: config.timezone,
      });
      await api.register(publicRoutes, { db: deps.db, clock: deps.clock, mp: deps.mp, log: app.log });
      await api.register(webhookRoutes, {
        db: deps.db,
        config,
        mp: deps.mp,
        owner: deps.owner,
        clock: deps.clock,
      });
      // Las rutas de cada task se registran acá (routes/*.ts).
      api.all('/*', async (_req, reply) => reply.status(404).send({ error: 'No encontrado' }));
    },
    { prefix: '/api' },
  );

  const staticDir = resolve(config.staticDir);
  if (existsSync(staticDir)) {
    await app.register(fastifyStatic, { root: staticDir });
    app.setNotFoundHandler((req, reply) => {
      const pathname = req.url.split('?')[0] ?? '';
      const isApi = pathname === '/api' || pathname.startsWith('/api/');
      // Archivos (con extensión) o /assets/: si no existen, 404 y no HTML.
      const isAsset = pathname.startsWith('/assets/') || /\.[a-z0-9]+$/i.test(pathname);
      if (req.method === 'GET' && !isApi && !isAsset) {
        return reply.sendFile('index.html');
      }
      return reply.status(404).send({ error: 'No encontrado' });
    });
  } else {
    app.setNotFoundHandler((_req, reply) => reply.status(404).send({ error: 'No encontrado' }));
  }

  return app;
}
