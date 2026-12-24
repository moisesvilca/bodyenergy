import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import pg from 'pg';
import * as schema from './schema.js';

/** Compatible con node-postgres (Neon) y con PGlite. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface CreateDbOptions {
  databaseUrl?: string;
  /** Carpeta de datos de PGlite; si falta, la base vive en memoria. */
  pgliteDir?: string;
  migrationsDir: string;
}

export async function createDb(opts: CreateDbOptions): Promise<{ db: Db; close(): Promise<void> }> {
  if (opts.databaseUrl) {
    const pool = new pg.Pool({ connectionString: opts.databaseUrl });
    // Neon cierra las conexiones inactivas: se loguea el error y no se tumba el proceso.
    pool.on('error', (err) => {
      console.error('[db] error en una conexión inactiva del pool:', err.message);
    });
    const db = drizzlePg(pool, { schema });
    await migratePg(db, { migrationsFolder: opts.migrationsDir });
    return { db, close: () => pool.end() };
  }
  // PGlite no crea los directorios intermedios (`.data/pglite`).
  if (opts.pgliteDir) mkdirSync(opts.pgliteDir, { recursive: true });
  const client = new PGlite(opts.pgliteDir);
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder: opts.migrationsDir });
  return { db, close: () => client.close() };
}
