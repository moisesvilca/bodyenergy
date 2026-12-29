import { fileURLToPath } from 'node:url';
import { buildApp } from '../src/app.js';
import { loadConfig, type Config } from '../src/config.js';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Db } from '../src/db/client.js';
import * as schema from '../src/db/schema.js';
import { ensureAdmin } from '../src/services/auth.js';
import { FakeClock, FakeEmail, FakeMp, FakeOwner } from './fakes.js';

// Independiente del cwd: se resuelve desde este archivo.
const migrationsDir = fileURLToPath(new URL('../drizzle', import.meta.url));

/** Config de tests: no lee `process.env`, así que no depende de credenciales reales. */
export function testConfig(overrides: Partial<Config> = {}): Config {
  return {
    ...loadConfig({}),
    migrationsDir,
    logLevel: 'silent',
    // Directorio inexistente: por defecto los tests no sirven archivos estáticos.
    staticDir: '/no-existe/frontend/dist',
    jwtSecret: 'test-secret',
    publicUrl: 'https://gym.test',
    mp: { webhookSecret: 'test-webhook-secret' },
    ...overrides,
  };
}

/** Crea el admin `dueno@test.com`, hace login y devuelve el header de autorización. */
export async function authHeader(
  ctx: Pick<Awaited<ReturnType<typeof createTestContext>>, 'app' | 'db'>,
): Promise<{ authorization: string }> {
  const password = 'clave-de-test';
  await ensureAdmin(ctx.db, { email: 'dueno@test.com', password });
  const res = await ctx.app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: 'dueno@test.com', password },
  });
  return { authorization: `Bearer ${res.json().token}` };
}

// Base migrada una sola vez por worker; cada test recibe un clon aislado.
let template: Promise<PGlite> | undefined;

async function freshDb(): Promise<{ db: Db; close(): Promise<void> }> {
  template ??= (async () => {
    const client = new PGlite();
    await migrate(drizzle(client, { schema }), { migrationsFolder: migrationsDir });
    return client;
  })();
  const clone = (await (await template).clone()) as PGlite;
  return { db: drizzle(clone, { schema }) as unknown as Db, close: () => clone.close() };
}

export async function createTestContext(
  overrides: Partial<Config> = {},
  extra: { telegramConfigured?: boolean } = {},
) {
  const config = testConfig(overrides);
  const { db, close: closeDb } = await freshDb();
  const mp = new FakeMp();
  const owner = new FakeOwner();
  const email = new FakeEmail();
  const clock = new FakeClock(config, '2027-01-10T12:00:00-03:00');
  const app = await buildApp({ db, config, mp, owner, email, clock, ...extra });
  await app.ready();

  return {
    app,
    db,
    mp,
    owner,
    email,
    clock,
    config,
    async close() {
      await app.close();
      await closeDb();
    },
  };
}
