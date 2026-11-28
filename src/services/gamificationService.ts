/**
 * Turns learning events into XP, daily activity and badges, and summarises them
 * for Home. Learning is always recorded; the Settings toggle only hides the
 * game layer, so switching it on later shows real history.
 */
import { streakRules, xpRules, levels } from '@/config/gamification';
import { learningConfig } from '@/config/learning';
import type { Tx } from '@/db/client';
import { db } from '@/db/client';
import {
  evaluateAchievements,
  newlyEarned,
  nextAchievement,
  type AchievementDef,
  type AchievementProgress,
  type PlayerStats,
} from '@/domain/gamification/achievements';
import { mockBadges } from '@/domain/gamification/badges';
import { levelForXp, type LevelProgress } from '@/domain/gamification/levels';
import { computeStreak, lastNDays, type StreakResult } from '@/domain/gamification/streak';
import { deriveXp, ledgerStateFrom, type LearningEvent, type XpEntry } from '@/domain/gamification/xp';
import { toDayKey, type DayKey } from '@/lib/day';
import type { Attempt } from '@/repositories/attemptRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { gamificationRepo } from '@/repositories/gamificationRepo';
import { getSettings, isBoardModeActive } from '@/stores/settings';

import { analyticsService } from './analyticsService';

interface RecordInput {
  attempt: Attempt;
  events: LearningEvent[];
  answered: number;
  today: DayKey;
  isFullMock: boolean;
  totalQuestions: number;
}

export interface GameSummary {
  streak: StreakResult;
  xpTotal: number;
  xpToday: number;
  level: LevelProgress;
  dailyTarget: number;
  practicedToday: number;
}

/** Everything a session can change, taken just before and just after submit. */
export interface GameSnapshot {
  xp: number;
  level: LevelProgress;
  streak: StreakResult;
  stats: PlayerStats;
  practicedToday: number;
  dailyTarget: number;
}

export interface RewardLine {
  label: string;
  amount: number;
}

/** What the result screen celebrates. Stored with the attempt, so reopening it shows the same. */
export interface SessionReward {
  xpGained: number;
  lines: RewardLine[];
  levelBefore: string;
  levelAfter: string;
  leveledUp: boolean;
  levelProgress: number;
  nextLevel: string | null;
  xpToNext: number | null;
  streak: number;
  streakExtended: boolean;
  todayCounts: boolean;
  practicedToday: number;
  dailyTarget: number;
  achievements: { id: string; title: string; description: string; icon: string; tier: string }[];
}

const REWARD_LABELS: [prefix: string, label: string][] = [
  ['first:', 'New questions answered right'],
  ['repeat:', 'Repeats answered right'],
  ['revision:', 'Revision cleared on schedule'],
  ['tag:', 'Mistakes reflected on'],
  ['challenge-streak:', 'Challenge streak bonus'],
  ['challenge:', 'Daily challenge finished'],
  ['mock:', 'Full paper finished'],
];

function rewardLines(entries: readonly XpEntry[]): RewardLine[] {
  const totals = new Map<string, number>();
  for (const e of entries) {
    const label = REWARD_LABELS.find(([p]) => e.key.startsWith(p))?.[1] ?? 'Learning';
    totals.set(label, (totals.get(label) ?? 0) + e.amount);
  }
  return [...totals].filter(([, n]) => n > 0).map(([label, amount]) => ({ label, amount }));
}

const rewardKey = (attemptId: string) => `reward:${attemptId}`;

export function dailyPracticeTarget(today: DayKey = toDayKey()): number {
  return isBoardModeActive(getSettings().boardModeRanges, today)
    ? learningConfig.boardModeDailyPracticeTarget
    : learningConfig.dailyPracticeTarget;
}

export const gamificationService = {
  /** Called inside the submit transaction. Returns the XP awarded. */
  record(tx: Tx, input: RecordInput): XpEntry[] {
    const { attempt, events, answered, today } = input;

    const entries = deriveXp(events, xpRules, ledgerStateFrom(gamificationRepo.ledger(tx)));
    gamificationRepo.insertXp(tx, entries);

    const prev = gamificationRepo.activity(today, tx) ?? {
      day: today,
      practiceAnswered: 0,
      revisionDone: 0,
      challengeDone: false,
      meaningful: false,
    };
    const next = { ...prev };
    if (attempt.mode === 'REVISION') next.revisionDone += answered;
    else next.practiceAnswered += answered;
    if (attempt.mode === 'CHALLENGE') next.challengeDone = true;
    next.meaningful =
      next.challengeDone ||
      (attempt.mode === 'REVISION' && answered > 0) ||
      prev.meaningful ||
      next.practiceAnswered >= dailyPracticeTarget(today);
    gamificationRepo.saveActivity(tx, next);

    if (attempt.mode === 'MOCK') {
      const isFirstFullMock =
        input.isFullMock && !gamificationRepo.badges().some((b) => b.badgeId === 'FIRST_FULL_MOCK');
      // Careless tags are added after submit, so CAREFUL is evaluated from the review screen later.
      const awards = mockBadges(
        {
          attemptId: attempt.id,
          totalQuestions: input.totalQuestions,
          attempted: answered,
          carelessTagged: 0,
          wrong: 0,
          isFullMock: input.isFullMock,
        },
        isFirstFullMock,
      ).filter((b) => b.badgeId !== 'CAREFUL');
      gamificationRepo.insertBadges(tx, awards, xpRules.version);
    }
    return entries;
  },

  playerStats(today: DayKey = toDayKey()): PlayerStats {
    const streak = computeStreak(
      gamificationRepo.meaningfulDays(),
      getSettings().boardModeRanges,
      today,
      streakRules,
    );
    return {
      ...gamificationRepo.counts(),
      bestStreak: streak.longest,
      masteredTopics: analyticsService.masteredTopicCount(),
    };
  },

  snapshot(today: DayKey = toDayKey()): GameSnapshot {
    const summary = gamificationService.summary(today);
    return {
      xp: summary.xpTotal,
      level: summary.level,
      streak: summary.streak,
      stats: gamificationService.playerStats(today),
      practicedToday: summary.practicedToday,
      dailyTarget: summary.dailyTarget,
    };
  },

  /** Compares two snapshots and stores what the session earned, for the result screen. */
  saveReward(attemptId: string, before: GameSnapshot, after: GameSnapshot, entries: readonly XpEntry[]) {
    const nextAt = after.level.next?.minXp ?? null;
    const reward: SessionReward = {
      xpGained: entries.reduce((n, e) => n + e.amount, 0),
      lines: rewardLines(entries),
      levelBefore: before.level.level.title,
      levelAfter: after.level.level.title,
      leveledUp: after.level.index > before.level.index,
      levelProgress: after.level.progress,
      nextLevel: after.level.next?.title ?? null,
      xpToNext: nextAt != null ? Math.max(nextAt - after.xp, 0) : null,
      streak: after.streak.current,
      streakExtended: after.streak.todayDone && !before.streak.todayDone,
      todayCounts: after.streak.todayDone,
      practicedToday: after.practicedToday,
      dailyTarget: after.dailyTarget,
      achievements: newlyEarned(before.stats, after.stats).map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        icon: a.icon,
        tier: a.tier,
      })),
    };
    db.transaction((tx) => contentRepo.setMeta(tx, rewardKey(attemptId), JSON.stringify(reward)));
    return reward;
  },

  /**
   * Runs a learning action outside a test (reading or checking a card) and returns any
   * achievements it unlocked, so the screen can celebrate them on the spot.
   */
  unlockedBy(action: () => void, today: DayKey = toDayKey()): AchievementDef[] {
    let before: PlayerStats | undefined;
    try {
      before = gamificationService.playerStats(today);
    } catch {
      before = undefined;
    }
    action();
    if (!before) return [];
    try {
      return newlyEarned(before, gamificationService.playerStats(today));
    } catch {
      return [];
    }
  },

  rewardFor(attemptId: string): SessionReward | null {
    const raw = contentRepo.getMeta(rewardKey(attemptId));
    if (!raw) return null;
    try {
      return JSON.parse(raw) as SessionReward;
    } catch {
      return null;
    }
  },

  achievements(today: DayKey = toDayKey()): {
    list: AchievementProgress[];
    next: AchievementProgress | undefined;
  } {
    const stats = gamificationService.playerStats(today);
    return { list: evaluateAchievements(stats), next: nextAchievement(stats) };
  },

  /** The last seven days, oldest first, with whether each counted toward the streak. */
  week(today: DayKey = toDayKey()): { day: DayKey; label: string; done: boolean; isToday: boolean }[] {
    const days = lastNDays(today, 7);
    const done = gamificationRepo.activityFor(days);
    return days.map((day) => ({
      day,
      label: new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'narrow', timeZone: 'UTC' }),
      done: done.get(day) ?? false,
      isToday: day === today,
    }));
  },

  summary(today: DayKey = toDayKey()): GameSummary {
    const settings = getSettings();
    const xpTotal = gamificationRepo.totalXp();
    return {
      streak: computeStreak(gamificationRepo.meaningfulDays(), settings.boardModeRanges, today, streakRules),
      xpTotal,
      xpToday: gamificationRepo.xpOnDay(today),
      level: levelForXp(xpTotal, levels),
      dailyTarget: dailyPracticeTarget(today),
      practicedToday: gamificationRepo.activity(today)?.practiceAnswered ?? 0,
    };
  },
};
