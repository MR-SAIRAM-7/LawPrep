/**
 * The single SQLite connection. expo-sqlite is synchronous, so repository
 * functions are synchronous too; keep heavy work out of render paths.
 */
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import * as schema from './schema';

export const DATABASE_NAME = 'lawprep.db';

export const sqlite = openDatabaseSync(DATABASE_NAME);
sqlite.execSync('PRAGMA journal_mode = WAL;');

export const db = drizzle(sqlite, { schema });

/** Native opens synchronously; the web build (client.web.ts) has to wait for its worker. */
export const whenDatabaseReady: Promise<void> = Promise.resolve();

export type Db = typeof db;
/** A transaction handle, for repository functions that accept one. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type Executor = Db | Tx;
