/**
 * Turns learning events into XP, daily activity and badges, and summarises them
 * for Home. Learning is always recorded; the Settings toggle only hides the
 * game layer, so switching it on later shows real history.
 */
import { streakRules, xpRules, levels } from '@/config/gamification';
import { learningConfig } from '@/config/learning';
import type { Tx } from '@/db/client';
import { mockBadges } from '@/domain/gamification/badges';
import { levelForXp, type LevelProgress } from '@/domain/gamification/levels';
import { computeStreak, type StreakResult } from '@/domain/gamification/streak';
import { deriveXp, ledgerStateFrom, type LearningEvent } from '@/domain/gamification/xp';
import { toDayKey, type DayKey } from '@/lib/day';
import type { Attempt } from '@/repositories/attemptRepo';
import { gamificationRepo } from '@/repositories/gamificationRepo';
import { getSettings, isBoardModeActive } from '@/stores/settings';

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

export function dailyPracticeTarget(today: DayKey = toDayKey()): number {
  return isBoardModeActive(getSettings().boardModeRanges, today)
    ? learningConfig.boardModeDailyPracticeTarget
    : learningConfig.dailyPracticeTarget;
}

export const gamificationService = {
  /** Called inside the submit transaction. */
  record(tx: Tx, input: RecordInput) {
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
