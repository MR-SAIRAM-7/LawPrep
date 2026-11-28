/** XP ledger, daily activity and badges (Phase 2). */
import { asc, desc, eq, sum } from 'drizzle-orm';

import { db, type Executor } from '@/db/client';
import { badgeAwards, dailyActivity, xpEvents } from '@/db/schema';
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
};
