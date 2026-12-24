import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { todayIn } from './domain/dates.js';
import { createIntegrations } from './integrations/index.js';
import { ensureAdmin } from './services/auth.js';

const config = loadConfig(process.env);
const { db } = await createDb({
  databaseUrl: config.databaseUrl,
  pgliteDir: config.pgliteDir,
  migrationsDir: config.migrationsDir,
});
await ensureAdmin(db, config.admin);

const { mp, owner, email } = createIntegrations(config);
const clock = {
  now: () => new Date(),
  today: () => todayIn(config.timezone, new Date()),
};

const app = await buildApp({ db, config, mp, owner, email, clock });
await app.listen({ port: config.port, host: '0.0.0.0' });
console.log(`Body Energy escuchando en el puerto ${config.port}`);

// TODO Task 12: startReminderSchedule({ db, config, email, clock }, app.log)
