/**
 * Web build of the database client (used by the browser preview, `npm run web`).
 * expo-sqlite on web runs SQLite in a worker; the synchronous API works only after the worker
 * has loaded, so the connection opens asynchronously and the root layout waits for
 * `whenDatabaseReady` before anything queries. Native builds use client.ts.
 */
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseAsync, openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import * as schema from './schema';

export const DATABASE_NAME = 'lawprep.db';

let real: SQLiteDatabase | null = null;

export const whenDatabaseReady: Promise<void> = (async () => {
  await openDatabaseAsync(DATABASE_NAME);
  real = openDatabaseSync(DATABASE_NAME);
})();

/** Forwards to the real connection once it is open. */
export const sqlite = new Proxy({} as SQLiteDatabase, {
  get(_target, prop) {
    if (!real) throw new Error('The database is still opening');
    const value = (real as unknown as Record<PropertyKey, unknown>)[prop];
    return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(real) : value;
  },
});

export const db = drizzle(sqlite, { schema });

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type Executor = Db | Tx;
