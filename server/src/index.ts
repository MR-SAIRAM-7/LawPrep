/** Server entry point: config → database migrations → HTTP server → scheduler. */
import { buildApp } from './app';
import { ensureExamProfiles, refreshTaxonomy } from './content/bootstrap';
import { loadConfig } from './config';
import { createDatabase, runMigrations } from './db/client';
import { GenerationService } from './generation/service';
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
  await ensureExamProfiles(database.db, logger);
  await refreshTaxonomy(database.db);
  for (const w of config.warnings) logger.warn(w);

  const push = new PushService(database.db, config);
  const generation = new GenerationService({ database, config, logger: plainLogger(logger), push });
  const models = generation.models(await generation.settings());
  if (!models.writer) {
    logger.warn(
      'No language model API key set (ANTHROPIC_API_KEY, GEMINI_API_KEY, GROQ_API_KEY or OPENAI_API_KEY): generation is paused.',
    );
  } else {
    logger.info(`Models: writer ${models.writer.label}; checker ${models.checker?.label}`);
  }

  const scheduler = startScheduler(generation, plainLogger(logger));
  const app = await buildApp({ config, database, generation, push, logger, scheduler });
  await app.listen({ port: config.PORT, host: config.HOST });

  let closing = false;
  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    logger.info(`${signal} received, shutting down`);
    scheduler.stop();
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
