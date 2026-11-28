/** XP ledger, daily activity and badges (Phase 2). */
import { and, asc, count, desc, eq, inArray, isNotNull, like, sum } from 'drizzle-orm';

import { db, type Executor } from '@/db/client';
import {
  attempts,
  badgeAwards,
  cardProgress,
  dailyActivity,
  dailyChallenges,
  questionSets,
  responses,
  xpEvents,
} from '@/db/schema';
import type { BadgeAward } from '@/domain/gamification/badges';
import type { XpCategory, XpEntry } from '@/domain/gamification/xp';
import type { DayKey } from '@/lib/day';

export interface DailyActivity {
  day: DayKey;
  practiceAnswered: number;
  revisionDone: number;
  challengeDone: boolean;
  meaningful: boolean;
}

export const gamificationRepo = {
  ledger(tx: Executor = db): XpEntry[] {
    return tx
      .select()
      .from(xpEvents)
      .orderBy(asc(xpEvents.at))
      .all()
      .map((r) => ({ ...r, category: r.category as XpCategory, reason: r.reason as XpEntry['reason'] }));
  },

  insertXp(tx: Executor, entries: readonly XpEntry[]) {
    for (const e of entries) tx.insert(xpEvents).values(e).onConflictDoNothing().run();
  },

  totalXp(): number {
    return Number(
      db
        .select({ total: sum(xpEvents.amount) })
        .from(xpEvents)
        .get()?.total ?? 0,
    );
  },

  xpOnDay(day: DayKey): number {
    return Number(
      db
        .select({ total: sum(xpEvents.amount) })
        .from(xpEvents)
        .where(eq(xpEvents.day, day))
        .get()?.total ?? 0,
    );
  },

  activity(day: DayKey, tx: Executor = db): DailyActivity | undefined {
    return tx.select().from(dailyActivity).where(eq(dailyActivity.day, day)).get();
  },

  saveActivity(tx: Executor, a: DailyActivity) {
    const row = { ...a, updatedAt: Date.now() };
    tx.insert(dailyActivity).values(row).onConflictDoUpdate({ target: dailyActivity.day, set: row }).run();
  },

  meaningfulDays(): DayKey[] {
    return db
      .select({ day: dailyActivity.day })
      .from(dailyActivity)
      .where(eq(dailyActivity.meaningful, true))
      .all()
      .map((r) => r.day);
  },

  badges(): (BadgeAward & { awardedAt: number })[] {
    return db
      .select()
      .from(badgeAwards)
      .orderBy(desc(badgeAwards.awardedAt))
      .all()
      .map((r) => ({
        badgeId: r.badgeId as BadgeAward['badgeId'],
        key: r.key,
        evidence: r.evidence,
        awardedAt: r.awardedAt,
      }));
  },

  insertBadges(tx: Executor, awards: readonly BadgeAward[], ruleVersion: number, now = Date.now()) {
    for (const a of awards) {
      tx.insert(badgeAwards)
        .values({ key: a.key, badgeId: a.badgeId, evidence: a.evidence, awardedAt: now, ruleVersion })
        .onConflictDoNothing()
        .run();
    }
  },

  /** Counts behind the achievements (everything except streak and mastery). */
  counts(tx: Executor = db) {
    const n = (rows: { n: number }[]) => rows[0]?.n ?? 0;
    const submitted = eq(attempts.status, 'SUBMITTED');
    const answered = n(
      tx
        .select({ n: count() })
        .from(responses)
        .innerJoin(attempts, eq(attempts.id, responses.attemptId))
        .where(and(submitted, isNotNull(responses.selectedKey)))
        .all(),
    );
    const cardsRead = n(
      tx
        .select({ n: count() })
        .from(cardProgress)
        .where(inArray(cardProgress.status, ['READ', 'CHECKED']))
        .all(),
    );
    const cardsChecked = n(
      tx.select({ n: count() }).from(cardProgress).where(eq(cardProgress.status, 'CHECKED')).all(),
    );
    const revisionCleared = n(
      tx.select({ n: count() }).from(xpEvents).where(like(xpEvents.key, 'revision:%')).all(),
    );
    const challengesDone = n(
      tx.select({ n: count() }).from(dailyChallenges).where(isNotNull(dailyChallenges.completedAt)).all(),
    );
    const papers = tx
      .select({ kind: questionSets.kind, questionCount: questionSets.questionCount })
      .from(attempts)
      .innerJoin(questionSets, eq(questionSets.id, attempts.setId))
      .where(and(submitted, eq(attempts.mode, 'MOCK'), inArray(questionSets.kind, ['mock', 'pyq_paper'])))
      .all();
    return {
      answered,
      cardsRead,
      cardsChecked,
      revisionCleared,
      challengesDone,
      papersDone: papers.length,
      pyqPapersDone: papers.filter((p) => p.kind === 'pyq_paper').length,
    };
  },

  /** Meaningful-day flags for the given days (for the week strip on Home). */
  activityFor(days: readonly DayKey[]): Map<DayKey, boolean> {
    if (!days.length) return new Map();
    return new Map(
      db
        .select({ day: dailyActivity.day, meaningful: dailyActivity.meaningful })
        .from(dailyActivity)
        .where(inArray(dailyActivity.day, [...days]))
        .all()
        .map((r) => [r.day, r.meaningful]),
    );
  },
};
