export interface Config {
  isProduction: boolean;
  /** Nivel del logger de Fastify (`silent` en los tests). */
  logLevel: string;
  /** Saltos de proxy confiables para `req.ip` (0 = no confiar en X-Forwarded-For). */
  trustProxy: number;
  port: number;
  publicUrl: string;
  jwtSecret: string;
  timezone: string;
  reminderHour: number;
  databaseUrl?: string;
  pgliteDir: string;
  migrationsDir: string;
  staticDir: string;
  mp: { accessToken?: string; webhookSecret?: string };
  telegram: { botToken?: string; chatId?: string };
  smtp: { host: string; port: number; user?: string; password?: string; from?: string };
  admin?: { email: string; password: string };
}

/** Variables obligatorias en producción. */
const REQUIRED_IN_PRODUCTION = [
  'PUBLIC_URL',
  'JWT_SECRET',
  'DATABASE_URL',
  'MP_ACCESS_TOKEN',
  'MP_WEBHOOK_SECRET',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_CHAT_ID',
] as const;

/** Un valor vacío cuenta como ausente. */
function opt(env: NodeJS.ProcessEnv, key: string): string | undefined {
  const v = env[key]?.trim();
  return v ? v : undefined;
}

function int(env: NodeJS.ProcessEnv, key: string, fallback: number): number {
  const raw = opt(env, key);
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n)) throw new Error(`${key} tiene que ser un número entero`);
  return n;
}

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const isProduction = env.NODE_ENV === 'production';

  if (isProduction) {
    const missing = REQUIRED_IN_PRODUCTION.filter((k) => !opt(env, k));
    if (missing.length > 0) {
      throw new Error(`Faltan variables de entorno obligatorias en producción: ${missing.join(', ')}`);
    }
  }

  const jwtSecret = opt(env, 'JWT_SECRET') ?? 'dev-secret';
  if (isProduction && jwtSecret.length < 32) {
    throw new Error('JWT_SECRET debe tener al menos 32 caracteres');
  }
  const trustProxy = int(env, 'TRUST_PROXY', 1);
  if (trustProxy < 0) throw new Error('TRUST_PROXY tiene que ser un número entero mayor o igual a 0');

  const adminEmail = opt(env, 'ADMIN_EMAIL');
  const adminPassword = opt(env, 'ADMIN_PASSWORD');

  return {
    isProduction,
    logLevel: 'info',
    trustProxy,
    port: int(env, 'PORT', 3000),
    publicUrl: (opt(env, 'PUBLIC_URL') ?? 'http://localhost:5173').replace(/\/+$/, ''),
    jwtSecret,
    timezone: opt(env, 'TZ_GIMNASIO') ?? 'America/Argentina/Cordoba',
    reminderHour: int(env, 'REMINDER_HOUR', 9),
    databaseUrl: opt(env, 'DATABASE_URL'),
    pgliteDir: opt(env, 'PGLITE_DIR') ?? '.data/pglite',
    migrationsDir: opt(env, 'MIGRATIONS_DIR') ?? 'drizzle',
    staticDir: opt(env, 'STATIC_DIR') ?? '../frontend/dist',
    mp: { accessToken: opt(env, 'MP_ACCESS_TOKEN'), webhookSecret: opt(env, 'MP_WEBHOOK_SECRET') },
    telegram: { botToken: opt(env, 'TELEGRAM_BOT_TOKEN'), chatId: opt(env, 'TELEGRAM_CHAT_ID') },
    smtp: {
      host: 'smtp.gmail.com',
      port: 465,
      user: opt(env, 'SMTP_USER'),
      password: opt(env, 'SMTP_PASSWORD'),
      from: opt(env, 'SMTP_FROM'),
    },
    admin: adminEmail && adminPassword ? { email: adminEmail, password: adminPassword } : undefined,
  };
}
