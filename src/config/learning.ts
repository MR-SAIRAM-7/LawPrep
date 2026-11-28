/**
 * Learning thresholds. Tune these during the pilot; nothing else needs to change.
 * Documented in docs/PLAN.md, Appendix A.
 */
import type { SectionId } from '@/domain/content/taxonomy';
import type { MasteryRules } from '@/domain/mastery/tiers';

export const learningConfig = {
  weakTopic: { maxAccuracy: 0.5, minAttempted: 10 },
  slowAndWrongFactor: 1.5,
  sectionTestSecondsPerQuestion: 45,
  revisionIntervalsDays: [1, 3, 7, 14] as readonly number[],
  dailyPracticeTarget: 20,
  boardModeDailyPracticeTarget: 10,
  practiceSessionSizes: [10, 20, 30] as readonly number[],
  mockPacingCheckpointsMin: [30, 60] as readonly number[],
  trendWindow: 3,
} as const;

export const masteryRules: MasteryRules = {
  bronze: { minFresh: 10, minAccuracy: 0.6, minSessions: 1 },
  silver: { minFresh: 25, minAccuracy: 0.7, minSessions: 3 },
  gold: { minFresh: 40, minAccuracy: 0.8, minSessions: 4, minRetentionPasses: 3 },
  retentionDelayDays: 7,
};

export const dailyChallengeConfig = {
  mix: { GK_MA: 3, CURRENT_AFFAIRS: 2, LAW_APTITUDE: 5 } satisfies Partial<Record<SectionId, number>>,
  maxFocusQuestions: 3,
  avoidReuseDays: 14,
} as const;
