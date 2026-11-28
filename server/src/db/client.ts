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
  pool: Pool;
  close: () => Promise<void>;
}

export function createDatabase(
  config: Pick<Config, 'DATABASE_URL' | 'databaseSsl' | 'DATABASE_POOL_MAX'>,
): Database {
  const pool = new Pool({
    connectionString: config.DATABASE_URL,
    max: config.DATABASE_POOL_MAX,
    ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    application_name: 'lawprep-server',
  });
  // An idle client can error when the database restarts; the pool replaces it.
  pool.on('error', () => undefined);
  const db = drizzle(pool, { schema });
  return { db, pool, close: () => pool.end() };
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
  const client = await database.pool.connect();
  try {
    await client.query('select pg_advisory_lock($1)', [LOCKS.migrate]);
    await migrate(drizzle(client, { schema }), { migrationsFolder: migrationsDir() });
  } finally {
    await client.query('select pg_advisory_unlock($1)', [LOCKS.migrate]).catch(() => undefined);
    client.release();
  }
}
