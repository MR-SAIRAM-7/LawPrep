import fs from 'node:fs';
import path from 'node:path';

import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import type { Config } from '../config';

import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type Executor = Db | Tx;

export interface Database {
  db: Db;
  /** Everyday queries (DATABASE_URL; may be a transaction-mode pooler such as Neon's `-pooler`). */
  pool: Pool;
  /**
   * Connections that keep session state: migrations and advisory locks. A direct connection
   * (DATABASE_URL_UNPOOLED) when one is set, otherwise the same pool.
   */
  sessionPool: Pool;
  close: () => Promise<void>;
}

export function createDatabase(
  config: Pick<Config, 'DATABASE_URL' | 'databaseSsl' | 'DATABASE_POOL_MAX'> &
    Partial<Pick<Config, 'DATABASE_URL_UNPOOLED'>>,
): Database {
  const open = (connectionString: string, max: number) => {
    const p = new Pool({
      connectionString,
      max,
      ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      application_name: 'lawprep-server',
    });
    // An idle client can error when the database restarts; the pool replaces it.
    p.on('error', () => undefined);
    return p;
  };
  const pool = open(config.DATABASE_URL, config.DATABASE_POOL_MAX);
  const direct = config.DATABASE_URL_UNPOOLED && config.DATABASE_URL_UNPOOLED !== config.DATABASE_URL;
  // One connection holds a generation run's lock; one more lets migrations or a second start attempt run.
  const sessionPool = direct ? open(config.DATABASE_URL_UNPOOLED!, 2) : pool;
  const db = drizzle(pool, { schema });
  return {
    db,
    pool,
    sessionPool,
    close: async () => {
      await pool.end();
      if (sessionPool !== pool) await sessionPool.end();
    },
  };
}

/** server/drizzle, found from both dist/ (production bundle) and src/db/ (tests). */
export function migrationsDir(): string {
  const candidates = [
    path.resolve(__dirname, '..', 'drizzle'),
    path.resolve(__dirname, '..', '..', 'drizzle'),
  ];
  const found = candidates.find((dir) => fs.existsSync(path.join(dir, 'meta', '_journal.json')));
  if (!found) throw new Error(`Migrations folder not found (looked in ${candidates.join(', ')})`);
  return found;
}

/** Advisory-lock keys (any stable 64-bit numbers). */
export const LOCKS = { migrate: 7_311_001, generate: 7_311_002 } as const;

/** Applies pending migrations; an advisory lock keeps two instances from racing. */
export async function runMigrations(database: Database): Promise<void> {
  const client = await database.sessionPool.connect();
  try {
    await client.query('select pg_advisory_lock($1)', [LOCKS.migrate]);
    await migrate(drizzle(client, { schema }), { migrationsFolder: migrationsDir() });
  } finally {
    await client.query('select pg_advisory_unlock($1)', [LOCKS.migrate]).catch(() => undefined);
    client.release();
  }
}
