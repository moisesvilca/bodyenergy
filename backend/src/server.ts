import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { todayIn } from './domain/dates.js';
import { createIntegrations } from './integrations/index.js';
import { ensureAdmin } from './services/auth.js';

const config = loadConfig(process.env);
const { db, close } = await createDb({
  databaseUrl: config.databaseUrl,
  pgliteDir: config.pgliteDir,
  migrationsDir: config.migrationsDir,
});
await ensureAdmin(db, config.admin);

const { mp, owner, email, telegramConfigured } = createIntegrations(config);
const clock = {
  now: () => new Date(),
  today: () => todayIn(config.timezone, new Date()),
};

const app = await buildApp({ db, config, mp, owner, email, clock, telegramConfigured });
await app.listen({ port: config.port, host: '0.0.0.0' });
console.log(`Body Energy escuchando en el puerto ${config.port}`);

// TODO Task 12: startReminderSchedule({ db, config, email, clock }, app.log)
// Al agregarlo, hay que detener el scheduler también en `shutdown` (antes de cerrar la app).

// Apagado ordenado: Railway manda SIGTERM al desplegar una versión nueva.
let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Recibido ${signal}, cerrando…`);
  try {
    await app.close();
    await close();
    process.exit(0);
  } catch (err) {
    console.error('Error al cerrar', err);
    process.exit(1);
  }
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
