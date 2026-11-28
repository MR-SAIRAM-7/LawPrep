import { sql } from 'drizzle-orm';
import pino from 'pino';

import { buildApp } from '../src/app';
import { ensureExamProfile } from '../src/content/bootstrap';
import { loadConfig, type Config } from '../src/config';
import { createDatabase, runMigrations, type Database } from '../src/db/client';
import { GenerationService } from '../src/generation/service';
import { mockProvider } from '../src/generation/llm/mock';
import { PushService } from '../src/push/expo';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://postgres@localhost:5433/lawprep_test';
export const ADMIN = 'test-admin-token-0123456789abcdef';

export function testConfig(overrides: Record<string, string> = {}): Config {
  return loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: TEST_DATABASE_URL,
    ADMIN_TOKEN: ADMIN,
    LLM_PROVIDER: 'mock',
    ENABLE_INTERNAL_SCHEDULER: 'false',
    LOG_LEVEL: 'silent',
    NEWS_FEEDS: 'https://feeds.test/news.xml',
    ...overrides,
  });
}

/** Recreates the schema from the migrations so every test file starts empty. */
export async function freshDatabase(): Promise<Database> {
  const database = createDatabase({
    DATABASE_URL: TEST_DATABASE_URL,
    databaseSsl: false,
    DATABASE_POOL_MAX: 5,
  });
  await database.db.execute(sql`drop schema if exists public cascade`);
  await database.db.execute(sql`drop schema if exists drizzle cascade`);
  await database.db.execute(sql`create schema public`);
  await runMigrations(database);
  return database;
}

export function rssFeed(count: number): string {
  const now = Date.now();
  const items = Array.from({ length: count }, (_, i) => {
    const date = new Date(now - i * 3_600_000).toUTCString();
    return `<item><title>Headline ${i}: Telangana scheme ${i}</title><link>https://news.test/${i}</link><description><![CDATA[<p>Details &amp; facts ${i}</p>]]></description><pubDate>${date}</pubDate></item>`;
  });
  return `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title>${items.join('')}</channel></rss>`;
}

/** A fetch stub: RSS for feed URLs, Expo-style tickets for push, 404 otherwise. */
export function fakeFetch(feedItems = 30): typeof fetch & { pushes: unknown[] } {
  const pushes: unknown[] = [];
  const impl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('feeds.test')) return new Response(rssFeed(feedItems), { status: 200 });
    if (url.includes('exp.host')) {
      const body = JSON.parse(String(init?.body)) as { to: string }[];
      pushes.push(body);
      return Response.json({
        data: body.map((m) =>
          m.to.includes('Dead')
            ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
            : { status: 'ok', id: 'x' },
        ),
      });
    }
    return new Response('not found', { status: 404 });
  }) as typeof fetch & { pushes: unknown[] };
  impl.pushes = pushes;
  return impl;
}

export async function testServer(overrides: Record<string, string> = {}) {
  const config = testConfig(overrides);
  const database = await freshDatabase();
  await ensureExamProfile(database.db);
  const fetchImpl = fakeFetch();
  const push = new PushService(database.db, config, fetchImpl);
  const quiet = { info: () => undefined, warn: () => undefined, error: () => undefined };
  const generation = new GenerationService({
    database,
    config,
    logger: quiet,
    llm: mockProvider(),
    push,
    fetchImpl,
  });
  const app = await buildApp({ config, database, generation, push, logger: pino({ level: 'silent' }) });
  await app.ready();
  const auth = { authorization: `Bearer ${ADMIN}` };
  return {
    app,
    config,
    database,
    generation,
    fetchImpl,
    auth,
    close: async () => {
      await app.close();
      await database.close();
    },
  };
}
