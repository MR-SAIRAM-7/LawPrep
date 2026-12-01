/**
 * Starts and runs content generation. Safe to trigger from several places at once
 * (internal scheduler, Render cron job, GitHub Actions, the admin page):
 *
 * - a Postgres advisory lock lets only one run proceed at a time, across processes;
 * - every task has a slot key, and a slot that already produced content is skipped,
 *   so the daily plan can run any number of times and still produce one day's content.
 *
 * Each run reads the current settings (admin page), the exam profile and the available
 * models afresh, so changes take effect on the next run without a restart.
 */
import { randomUUID } from 'node:crypto';

import type { PoolClient } from 'pg';

import type { Config } from '../config';
import { refreshTaxonomy } from '../content/bootstrap';
import { pyqTopicCounts, slotExists, topicCoverage } from '../content/repo';
import type { ExamProfile } from '../content/shared';
import { LOCKS, type Database } from '../db/client';
import type { RunStats } from '../db/schema';
import { conflict, errorMessage } from '../lib/errors';
import { dayKey, type DayKey } from '../lib/time';
import type { PushService } from '../push/expo';
import { getSettings, type GenerationSettings } from '../settings';

import { ContentGenerator } from './generator';
import { buildModels, type Models } from './llm/registry';
import { LlmError } from './llm/types';
import { refreshNews } from './news';
import { customPlan, dailyPlan, type CustomTask, type Plan } from './planner';
import { createRun, emptyStats, failStaleRuns, finishRun, RunLogger, type RunStatus } from './runs';

export type RunRequest = { plan: 'daily'; day?: DayKey } | { plan: 'custom'; tasks: CustomTask[] };

export interface RunSummary {
  runId: string;
  status: Exclude<RunStatus, 'running'>;
  stats: RunStats;
  error: string | null;
}

export interface Logger {
  info: (msg: string) => void;
  warn: (msg: string) => void;
  error: (msg: string) => void;
}

interface Prepared {
  runId: string;
  plan: Plan;
  lock: PoolClient;
  settings: GenerationSettings;
  profile: ExamProfile;
}

export class GenerationService {
  private current: { runId: string; startedAt: Date } | null = null;

  constructor(
    private readonly deps: {
      database: Database;
      config: Config;
      logger: Logger;
      push: PushService | null;
      fetchImpl?: typeof fetch;
      /** Test hook: replaces the models built from settings and API keys. */
      models?: (settings: GenerationSettings) => Models;
    },
  ) {}

  get running() {
    return this.current;
  }

  settings(): Promise<GenerationSettings> {
    return getSettings(this.deps.database.db, this.deps.config);
  }

  models(settings: GenerationSettings): Models {
    return this.deps.models?.(settings) ?? buildModels(this.deps.config, settings);
  }

  /** Starts a run and returns once it is recorded; the work continues in the background. */
  async start(req: RunRequest, trigger: string): Promise<{ runId: string }> {
    const prepared = await this.prepare(req, trigger);
    void this.execute(prepared).catch((e) =>
      this.deps.logger.error(`Generation crashed: ${errorMessage(e)}`),
    );
    return { runId: prepared.runId };
  }

  /** Runs to completion (CLI, scheduler, tests). */
  async run(req: RunRequest, trigger: string): Promise<RunSummary> {
    return this.execute(await this.prepare(req, trigger));
  }

  async refreshNews(settings?: GenerationSettings) {
    const s = settings ?? (await this.settings());
    return refreshNews(this.deps.database.db, s.content.newsFeeds, { fetchImpl: this.deps.fetchImpl });
  }

  private async prepare(req: RunRequest, trigger: string): Promise<Prepared> {
    const { database } = this.deps;
    // The lock is session state, so it lives on a direct connection (see db/client.ts).
    const lock = await database.sessionPool.connect();
    let locked = false;
    try {
      const { rows } = await lock.query<{ ok: boolean }>('select pg_try_advisory_lock($1) as ok', [
        LOCKS.generate,
      ]);
      locked = rows[0]?.ok === true;
      if (!locked) throw conflict('A generation run is already in progress. Try again when it finishes.');

      await failStaleRuns(database.db, 0);
      const settings = await this.settings();
      const profile = await refreshTaxonomy(database.db);
      if (!profile)
        throw conflict('No exam profile on the server. Add one on the admin page (Exam blueprint).');
      const day = req.plan === 'daily' && req.day ? req.day : dayKey(new Date(), settings.timezone);
      const [coverage, pyqCounts] = await Promise.all([
        topicCoverage(database.db),
        pyqTopicCounts(database.db),
      ]);
      const runKey = randomUUID().slice(0, 8);
      const plan =
        req.plan === 'daily'
          ? dailyPlan({ day, settings, profile, coverage, pyqCounts })
          : customPlan(runKey, day, req.tasks, {
              profile,
              coverage,
              pyqCounts,
              questionsPerSet: settings.daily.questionsPerSet,
            });
      const runId = await createRun(database.db, { planKey: plan.key, trigger, plan });
      this.current = { runId, startedAt: new Date() };
      return { runId, plan, lock, settings, profile };
    } catch (e) {
      if (locked) await lock.query('select pg_advisory_unlock($1)', [LOCKS.generate]).catch(() => undefined);
      lock.release();
      throw e;
    }
  }

  private async execute({ runId, plan, lock, settings, profile }: Prepared): Promise<RunSummary> {
    const { database, push } = this.deps;
    const log = new RunLogger(database.db, runId, this.deps.logger);
    const stats = emptyStats();
    let status: RunSummary['status'] = 'succeeded';
    let error: string | null = null;

    try {
      log.info(
        `${plan.label}: ${plan.tasks.length} tasks (${plan.tasks.map((t) => t.type).join(', ') || 'none'})`,
      );
      const pending = [];
      for (const task of plan.tasks) {
        if (await slotExists(database.db, task.slot)) stats.skipped += 1;
        else pending.push(task);
      }
      if (!pending.length) {
        status = 'skipped';
        log.info(
          plan.tasks.length
            ? 'Nothing to do: every task in this plan has already produced content.'
            : 'Nothing is scheduled for today (see Settings on the admin page).',
        );
        return await this.finish(runId, log, status, stats, null);
      }

      const models = this.models(settings);
      for (const p of models.missingKeys)
        log.warn(`Settings list ${p}, but its API key is not set on the server.`);
      if (!models.writer || !models.checker) {
        status = 'skipped';
        error =
          'No language model configured. Set at least one API key on the server: ANTHROPIC_API_KEY, GEMINI_API_KEY, GROQ_API_KEY or OPENAI_API_KEY.';
        log.warn(error);
        return await this.finish(runId, log, status, stats, error);
      }
      log.info(`Writer: ${models.writer.label}. Checker: ${models.checker.label}.`);

      if (pending.some((t) => t.type === 'mock' || (t.type === 'set' && t.section === 'CURRENT_AFFAIRS'))) {
        const news = await this.refreshNews(settings);
        log.info(`News: ${news.added} new of ${news.fetched} headlines from ${news.feeds} feeds`);
        for (const f of news.failed) log.warn(`News feed failed: ${f.url} (${f.error})`);
      }

      const generator = new ContentGenerator({
        db: database.db,
        settings,
        profile,
        writer: models.writer,
        checker: models.checker,
        log,
        runId,
        day: plan.day,
      });
      let failures = 0;
      for (const [i, task] of pending.entries()) {
        try {
          log.info(
            `Task ${i + 1}/${pending.length}: ${task.type}${'title' in task ? ` — ${task.title}` : ''}`,
          );
          const outcome = await generator.run(task);
          stats.rejected += outcome.rejected;
          // Explanations update an existing paper; they are not new content to announce.
          if (outcome.kind === 'explain') {
            if (!outcome.saved.length && outcome.rejected) failures += 1;
            continue;
          }
          if (outcome.kind === 'mock' && outcome.saved.length) stats.papers += 1;
          for (const s of outcome.saved) {
            if (s.type === 'set') {
              stats.sets += 1;
              stats.questions += s.questions;
            } else if (s.type === 'card') stats.cards += 1;
            else stats.materials += 1;
            (s.status === 'published' ? stats.published : stats.drafts).push(s.id);
          }
          if (!outcome.saved.length) failures += 1;
        } catch (e) {
          failures += 1;
          log.error(`Task ${i + 1} failed: ${errorMessage(e)}`);
          if (e instanceof LlmError && e.fatal) {
            error = errorMessage(e);
            log.error('Stopping: this error affects every task.');
            break;
          }
        }
      }
      stats.inputTokens = generator.usage.inputTokens;
      stats.outputTokens = generator.usage.outputTokens;
      stats.models = generator.byModel;
      status = failures === 0 ? 'succeeded' : failures >= pending.length ? 'failed' : 'partial';
      if (status !== 'succeeded') error ??= `${failures} of ${pending.length} tasks did not produce content`;
      log.info(
        `Done: ${stats.papers} papers, ${stats.cards} cards, ${stats.materials} notes, ${stats.sets} sets ` +
          `(${stats.questions} questions); ${stats.rejected} items rejected; tokens in/out ${stats.inputTokens}/${stats.outputTokens}`,
      );

      if (push && stats.published.length) await this.announce(stats, log);
      return await this.finish(runId, log, status, stats, error);
    } catch (e) {
      error = errorMessage(e);
      log.error(`Run failed: ${error}`);
      return await this.finish(runId, log, 'failed', stats, error);
    } finally {
      this.current = null;
      await lock.query('select pg_advisory_unlock($1)', [LOCKS.generate]).catch(() => undefined);
      lock.release();
    }
  }

  private async announce(stats: RunStats, log: RunLogger) {
    const practiceSets = stats.sets - stats.papers - stats.cards; // card quick checks travel as small sets
    const n = (count: number, one: string, many = `${one}s`) =>
      count ? `${count} ${count > 1 ? many : one}` : '';
    const parts = [
      n(stats.papers, 'model paper'),
      n(stats.cards, 'concept card'),
      n(stats.materials, 'study note'),
      n(Math.max(practiceSets, 0), 'practice set'),
    ].filter(Boolean);
    try {
      const r = await this.deps.push!.broadcast({
        title: stats.papers ? 'A new model paper is ready' : 'New practice is ready',
        body: `${parts.join(', ')} added. Open LawPrep to start.`,
        data: { type: 'new-content' },
      });
      log.info(r.skipped ? `Push: skipped (${r.skipped})` : `Push: ${r.sent} sent, ${r.failed} failed`);
    } catch (e) {
      log.warn(`Push failed: ${errorMessage(e)}`);
    }
  }

  private async finish(
    runId: string,
    log: RunLogger,
    status: RunSummary['status'],
    stats: RunStats,
    error: string | null,
  ): Promise<RunSummary> {
    await log.flush();
    await finishRun(this.deps.database.db, runId, { status, stats, error });
    return { runId, status, stats, error };
  }
}
