/**
 * In-process schedule, driven by the admin-page settings: today's plan at `dailyTime` in
 * `timezone` (if enabled), and a news refresh every six hours. Saving the settings page
 * calls `reschedule()`, so a new time applies at once. Runs alongside any external trigger;
 * the generation service makes repeated runs harmless.
 */
import { Cron } from 'croner';

import type { GenerationService, Logger } from './generation/service';
import { errorMessage } from './lib/errors';
import { dailyCron } from './settings';

export interface Scheduler {
  reschedule(): Promise<void>;
  stop(): void;
  next(): Date | null;
}

export function startScheduler(
  generation: GenerationService,
  log: Logger,
  opts: { catchUpDelayMs?: number } = {},
): Scheduler {
  let daily: Cron | null = null;
  let news: Cron | null = null;

  const runDaily = async (trigger: string) => {
    try {
      const r = await generation.run({ plan: 'daily' }, trigger);
      log.info(`Daily plan (${trigger}) finished: ${r.status}${r.error ? ` — ${r.error}` : ''}`);
    } catch (e) {
      log.warn(`Daily plan (${trigger}) not started: ${errorMessage(e)}`);
    }
  };

  const reschedule = async () => {
    daily?.stop();
    news?.stop();
    daily = null;
    const s = await generation.settings();
    news = new Cron('0 */6 * * *', { timezone: s.timezone, protect: true }, async () => {
      try {
        const r = await generation.refreshNews();
        log.info(`News refresh: ${r.added} new headlines, ${r.failed.length} feeds failed`);
      } catch (e) {
        log.warn(`News refresh failed: ${errorMessage(e)}`);
      }
    });
    if (!s.enabled) {
      log.info('Automatic generation is off (admin page → Settings); manual and external runs still work.');
      return;
    }
    daily = new Cron(dailyCron(s.dailyTime), { timezone: s.timezone, protect: true }, () =>
      runDaily('scheduler'),
    );
    log.info(
      `Scheduler: daily plan at ${s.dailyTime} (${s.timezone}); next ${daily.nextRun()?.toISOString()}`,
    );
  };

  void reschedule().catch((e) => log.warn(`Scheduler not started: ${errorMessage(e)}`));

  // Catch up after a restart or a sleep (Render's free plan sleeps when idle): finish today's
  // plan if it hasn't produced its content yet. Already-done tasks are skipped.
  const catchUp = setTimeout(async () => {
    try {
      if ((await generation.settings()).enabled) await runDaily('startup');
    } catch (e) {
      log.warn(`Catch-up skipped: ${errorMessage(e)}`);
    }
  }, opts.catchUpDelayMs ?? 30_000);

  return {
    reschedule,
    next: () => daily?.nextRun() ?? null,
    stop: () => {
      clearTimeout(catchUp);
      daily?.stop();
      news?.stop();
    },
  };
}
