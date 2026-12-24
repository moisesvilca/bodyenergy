import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Config } from './config.js';
import type { Db } from './db/client.js';
import { registerErrorHandler } from './errors.js';
import type { Clock, EmailSender, MercadoPagoGateway, OwnerNotifier } from './integrations/types.js';

export interface AppDeps {
  db: Db;
  config: Config;
  mp: MercadoPagoGateway;
  owner: OwnerNotifier;
  email: EmailSender;
  clock: Clock;
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { config } = deps;
  const app = Fastify({ trustProxy: true, logger: config.isProduction });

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

  await app.register(
    async (api) => {
      api.get('/health', async () => ({ ok: true }));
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
