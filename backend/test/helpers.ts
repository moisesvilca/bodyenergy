import { fileURLToPath } from 'node:url';
import { buildApp } from '../src/app.js';
import { loadConfig, type Config } from '../src/config.js';
import { createDb } from '../src/db/client.js';
import { FakeClock, FakeEmail, FakeMp, FakeOwner } from './fakes.js';

// Independiente del cwd: se resuelve desde este archivo.
const migrationsDir = fileURLToPath(new URL('../drizzle', import.meta.url));

/** Config de tests: no lee `process.env`, así que no depende de credenciales reales. */
export function testConfig(overrides: Partial<Config> = {}): Config {
  return {
    ...loadConfig({}),
    migrationsDir,
    // Directorio inexistente: por defecto los tests no sirven archivos estáticos.
    staticDir: '/no-existe/frontend/dist',
    jwtSecret: 'test-secret',
    publicUrl: 'https://gym.test',
    ...overrides,
  };
}

export async function createTestContext(overrides: Partial<Config> = {}) {
  const config = testConfig(overrides);
  // PGlite en memoria: sin databaseUrl ni pgliteDir.
  const { db, close: closeDb } = await createDb({ migrationsDir: config.migrationsDir });
  const mp = new FakeMp();
  const owner = new FakeOwner();
  const email = new FakeEmail();
  const clock = new FakeClock(config, '2027-01-10T12:00:00-03:00');
  const app = await buildApp({ db, config, mp, owner, email, clock });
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
