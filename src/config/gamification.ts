/**
 * Gamification rules. Bump `xpRules.version` whenever a number changes; the XP
 * ledger records the version and totals can be recomputed from history.
 */
import type { ComebackRule } from '@/domain/gamification/badges';
import type { LevelDef } from '@/domain/gamification/levels';
import type { StreakRules } from '@/domain/gamification/streak';
import type { XpRules } from '@/domain/gamification/xp';

export const xpRules: XpRules = {
  version: 1,
  firstExposureCorrect: 10,
  repeatCorrect: 2,
  revisionCleared: 15,
  errorTagged: 3,
  dailyChallengeDone: 30,
  fullMockDone: 100,
  challengeStreakBonus: 25,
  challengeStreakDays: 3,
  dailyPracticeCap: 500,
};

export const streakRules: StreakRules = {
  tokenEveryNDays: 7,
  tokenCap: 2,
};

export const levels: readonly LevelDef[] = [
  { id: 'LAW_ASPIRANT', title: 'Law Aspirant', minXp: 0 },
  { id: 'COURTROOM_EXPLORER', title: 'Courtroom Explorer', minXp: 500 },
  { id: 'JUNIOR_LEGAL_SCHOLAR', title: 'Junior Legal Scholar', minXp: 1500 },
  { id: 'LEGAL_SCHOLAR', title: 'Legal Scholar', minXp: 3500 },
  { id: 'SENIOR_LEGAL_SCHOLAR', title: 'Senior Legal Scholar', minXp: 7000 },
  { id: 'LAWCET_CHAMPION', title: 'TG LAWCET Champion', minXp: 12000 },
];

export const comebackRule: ComebackRule = {
  baselineMaxAccuracy: 0.5,
  baselineMinAttempted: 10,
  targetAccuracy: 0.7,
  minFreshAfter: 15,
  minSessionsAfter: 2,
};
