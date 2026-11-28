/** Generation run records: what ran, what it produced, and a readable log. */
import { and, desc, eq, lt, sql } from 'drizzle-orm';

import type { Db } from '../db/client';
import { generationRuns, type RunLogEntry, type RunStats } from '../db/schema';

import type { GenLogger } from './generator';

export type RunStatus = 'running' | 'succeeded' | 'partial' | 'failed' | 'skipped';

export const emptyStats = (): RunStats => ({
  sets: 0,
  questions: 0,
  cards: 0,
  materials: 0,
  rejected: 0,
  skipped: 0,
  inputTokens: 0,
  outputTokens: 0,
  published: [],
  drafts: [],
  papers: 0,
  models: {},
});

export async function createRun(
  db: Db,
  input: { planKey: string; trigger: string; plan: unknown },
): Promise<string> {
  const [row] = await db
    .insert(generationRuns)
    .values({ planKey: input.planKey, trigger: input.trigger, plan: input.plan, status: 'running' })
    .returning({ id: generationRuns.id });
  return row.id;
}

export async function finishRun(
  db: Db,
  id: string,
  result: { status: Exclude<RunStatus, 'running'>; stats: RunStats; error?: string | null },
) {
  await db
    .update(generationRuns)
    .set({ status: result.status, stats: result.stats, error: result.error ?? null, finishedAt: new Date() })
    .where(eq(generationRuns.id, id));
}

/** Runs left `running` by a process that died (deploy, crash) can never finish. */
export async function failStaleRuns(db: Db, olderThanMs = 2 * 60 * 60 * 1000) {
  await db
    .update(generationRuns)
    .set({
      status: 'failed',
      error: 'Interrupted (the server restarted during the run)',
      finishedAt: new Date(),
    })
    .where(
      and(
        eq(generationRuns.status, 'running'),
        lt(generationRuns.startedAt, new Date(Date.now() - olderThanMs)),
      ),
    );
}

export async function listRuns(db: Db, limit = 30) {
  const rows = await db
    .select({
      id: generationRuns.id,
      planKey: generationRuns.planKey,
      trigger: generationRuns.trigger,
      status: generationRuns.status,
      startedAt: generationRuns.startedAt,
      finishedAt: generationRuns.finishedAt,
      stats: generationRuns.stats,
      error: generationRuns.error,
    })
    .from(generationRuns)
    .orderBy(desc(generationRuns.startedAt))
    .limit(limit);
  return rows;
}

export async function getRun(db: Db, id: string) {
  const [row] = await db.select().from(generationRuns).where(eq(generationRuns.id, id)).limit(1);
  return row ?? null;
}

/** Logs to the process logger and appends to the run's log column. */
export class RunLogger implements GenLogger {
  private pending: RunLogEntry[] = [];
  private flushing: Promise<void> = Promise.resolve();

  constructor(
    private readonly db: Db,
    private readonly runId: string,
    private readonly sink: {
      info: (m: string) => void;
      warn: (m: string) => void;
      error: (m: string) => void;
    },
  ) {}

  private add(level: RunLogEntry['level'], message: string) {
    this.sink[level](`[generate ${this.runId.slice(0, 8)}] ${message}`);
    this.pending.push({ at: new Date().toISOString(), level, message: message.slice(0, 1000) });
    void this.flush();
  }

  info(message: string) {
    this.add('info', message);
  }
  warn(message: string) {
    this.add('warn', message);
  }
  error(message: string) {
    this.add('error', message);
  }

  /** Appends buffered entries in order; safe to call often. */
  flush(): Promise<void> {
    this.flushing = this.flushing.then(async () => {
      if (!this.pending.length) return;
      const batch = this.pending.splice(0);
      await this.db
        .update(generationRuns)
        .set({ log: sql`${generationRuns.log} || ${JSON.stringify(batch)}::jsonb` })
        .where(eq(generationRuns.id, this.runId))
        .catch(() => undefined);
    });
    return this.flushing;
  }
}
