/** Server entry point: config → database migrations → HTTP server → scheduler. */
import { buildApp } from './app';
import { ensureExamProfile } from './content/bootstrap';
import { loadConfig } from './config';
import { createDatabase, runMigrations } from './db/client';
import { createLlm, GenerationService } from './generation/service';
import { failStaleRuns } from './generation/runs';
import { createLogger, plainLogger } from './logger';
import { PushService } from './push/expo';
import { startScheduler } from './scheduler';

async function main() {
  const config = loadConfig();
  const logger = createLogger(config);
  const database = createDatabase(config);

  logger.info('Applying database migrations…');
  await runMigrations(database);
  await failStaleRuns(database.db);
  await ensureExamProfile(database.db);

  const push = new PushService(database.db, config);
  const llm = createLlm(config);
  const generation = new GenerationService({ database, config, logger: plainLogger(logger), llm, push });
  if (!llm)
    logger.warn('No language model configured (set ANTHROPIC_API_KEY): automatic generation is paused.');

  const app = await buildApp({ config, database, generation, push, logger });
  await app.listen({ port: config.PORT, host: config.HOST });
  const stopScheduler = startScheduler(config, generation, plainLogger(logger));

  let closing = false;
  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    logger.info(`${signal} received, shutting down`);
    stopScheduler();
    const timer = setTimeout(() => process.exit(1), 15_000);
    timer.unref();
    try {
      await app.close();
      await database.close();
    } finally {
      process.exit(0);
    }
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('unhandledRejection', (e) => logger.error({ err: e }, 'Unhandled rejection'));
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
