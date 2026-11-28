/**
 * In-process schedule: today's plan every morning (05:10 India time by default) and a
 * news refresh a few times a day. Runs alongside any external trigger; the generation
 * service makes repeated runs harmless.
 */
import { Cron } from 'croner';

import type { Config } from './config';
import type { GenerationService, Logger } from './generation/service';
import { errorMessage } from './lib/errors';

export function startScheduler(config: Config, generation: GenerationService, log: Logger): () => void {
  if (!config.ENABLE_INTERNAL_SCHEDULER) {
    log.info('Internal scheduler is off (ENABLE_INTERNAL_SCHEDULER=false); use an external trigger.');
    return () => undefined;
  }
  const runDaily = async (trigger: string) => {
    try {
      const r = await generation.run({ plan: 'daily' }, trigger);
      log.info(`Daily plan (${trigger}) finished: ${r.status}${r.error ? ` — ${r.error}` : ''}`);
    } catch (e) {
      log.warn(`Daily plan (${trigger}) not started: ${errorMessage(e)}`);
    }
  };

  const daily = new Cron(
    config.GENERATION_CRON,
    { timezone: config.GENERATION_TIMEZONE, protect: true },
    () => runDaily('scheduler'),
  );
  const news = new Cron('0 */6 * * *', { timezone: config.GENERATION_TIMEZONE, protect: true }, async () => {
    try {
      const r = await generation.refreshNews();
      log.info(`News refresh: ${r.added} new headlines, ${r.failed.length} feeds failed`);
    } catch (e) {
      log.warn(`News refresh failed: ${errorMessage(e)}`);
    }
  });

  // Catch up after a restart or a sleep (Render's free plan sleeps when idle): if today's
  // plan hasn't produced its content yet, finish it. Already-done tasks are skipped.
  const catchUp = setTimeout(() => void runDaily('startup'), 30_000);

  log.info(
    `Scheduler: daily plan at "${config.GENERATION_CRON}" (${config.GENERATION_TIMEZONE}); next ${daily.nextRun()?.toISOString()}`,
  );
  return () => {
    clearTimeout(catchUp);
    daily.stop();
    news.stop();
  };
}
