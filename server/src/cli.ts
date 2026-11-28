/**
 * Command-line tasks (used by the Render cron job and for local work):
 *
 *   node dist/cli.js migrate                     apply database migrations
 *   node dist/cli.js generate --plan daily       run today's plan (idempotent)
 *   node dist/cli.js generate --plan daily --day 2026-12-01
 *   node dist/cli.js news                        refresh current-affairs headlines
 */
import { loadConfig } from './config';
import { createDatabase, runMigrations } from './db/client';
import { ensureExamProfiles, refreshTaxonomy } from './content/bootstrap';
import { GenerationService } from './generation/service';
import { isDayKey } from './lib/time';
import { createLogger, plainLogger } from './logger';
import { PushService } from './push/expo';

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const command = process.argv[2] ?? 'help';
  const config = loadConfig();
  const logger = createLogger(config);
  const database = createDatabase(config);
  try {
    await runMigrations(database);
    if (command === 'migrate') {
      logger.info('Migrations are up to date.');
      return 0;
    }
    const push = new PushService(database.db, config);
    await ensureExamProfiles(database.db, logger);
    await refreshTaxonomy(database.db);
    const generation = new GenerationService({ database, config, logger: plainLogger(logger), push });
    if (command === 'news') {
      const r = await generation.refreshNews();
      logger.info(`News: ${r.added} new of ${r.fetched} headlines; ${r.failed.length} feeds failed`);
      return 0;
    }
    if (command === 'generate') {
      const plan = flag('plan') ?? 'daily';
      if (plan !== 'daily') throw new Error('Only --plan daily is supported from the command line');
      const day = flag('day');
      if (day && !isDayKey(day)) throw new Error('--day must be YYYY-MM-DD');
      const r = await generation.run({ plan: 'daily', day }, 'cli');
      logger.info(`Run ${r.runId}: ${r.status}${r.error ? ` — ${r.error}` : ''}`);
      return r.status === 'failed' ? 1 : 0;
    }
    console.log('Usage: node dist/cli.js migrate | generate --plan daily [--day YYYY-MM-DD] | news');
    return command === 'help' ? 0 : 1;
  } finally {
    await database.close();
  }
}

main()
  .then((code) => process.exit(code))
  .catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
