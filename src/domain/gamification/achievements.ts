/**
 * Achievements: milestone badges derived from history, so they can always be recomputed and
 * never double-awarded. Each one rewards a learning behaviour (answering, revising, reading
 * concept cards, finishing papers, consistency), never time spent in the app.
 */

export interface PlayerStats {
  /** Questions answered in submitted sessions. */
  answered: number;
  /** Longest streak of meaningful days. */
  bestStreak: number;
  /** Concept cards opened. */
  cardsRead: number;
  /** Concept cards whose quick check was answered correctly. */
  cardsChecked: number;
  /** Revision questions cleared on schedule. */
  revisionCleared: number;
  /** Daily challenges finished. */
  challengesDone: number;
  /** Full papers (model or previous-year) finished. */
  papersDone: number;
  /** Previous-year papers finished. */
  pyqPapersDone: number;
  /** Topics at Bronze mastery or better. */
  masteredTopics: number;
}

export type AchievementTier = 'bronze' | 'silver' | 'gold';

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  /** MaterialCommunityIcons name. */
  icon: string;
  tier: AchievementTier;
  metric: keyof PlayerStats;
  target: number;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'FIRST_STEPS',
    title: 'First steps',
    description: 'Answer your first question',
    icon: 'shoe-print',
    tier: 'bronze',
    metric: 'answered',
    target: 1,
  },
  {
    id: 'CENTURY',
    title: 'Century',
    description: 'Answer 100 questions',
    icon: 'numeric',
    tier: 'bronze',
    metric: 'answered',
    target: 100,
  },
  {
    id: 'FIVE_HUNDRED',
    title: 'Five hundred strong',
    description: 'Answer 500 questions',
    icon: 'arm-flex-outline',
    tier: 'silver',
    metric: 'answered',
    target: 500,
  },
  {
    id: 'THOUSAND',
    title: 'Thousand-question club',
    description: 'Answer 1,000 questions',
    icon: 'trophy-outline',
    tier: 'gold',
    metric: 'answered',
    target: 1000,
  },
  {
    id: 'ON_A_ROLL',
    title: 'On a roll',
    description: 'Keep a 3-day streak',
    icon: 'fire',
    tier: 'bronze',
    metric: 'bestStreak',
    target: 3,
  },
  {
    id: 'FULL_WEEK',
    title: 'A full week',
    description: 'Keep a 7-day streak',
    icon: 'calendar-check-outline',
    tier: 'silver',
    metric: 'bestStreak',
    target: 7,
  },
  {
    id: 'SCHOLAR_HABIT',
    title: "A scholar's habit",
    description: 'Keep a 30-day streak',
    icon: 'crown-outline',
    tier: 'gold',
    metric: 'bestStreak',
    target: 30,
  },
  {
    id: 'CONCEPT_COLLECTOR',
    title: 'Concept collector',
    description: 'Read 10 concept cards',
    icon: 'cards-outline',
    tier: 'bronze',
    metric: 'cardsRead',
    target: 10,
  },
  {
    id: 'LIBRARY_REGULAR',
    title: 'Library regular',
    description: 'Read 50 concept cards',
    icon: 'bookshelf',
    tier: 'silver',
    metric: 'cardsRead',
    target: 50,
  },
  {
    id: 'QUICK_THINKER',
    title: 'Quick thinker',
    description: 'Pass 25 concept-card quick checks',
    icon: 'lightbulb-on-outline',
    tier: 'silver',
    metric: 'cardsChecked',
    target: 25,
  },
  {
    id: 'MEMORY_KEEPER',
    title: 'Memory keeper',
    description: 'Clear 25 revision questions on schedule',
    icon: 'brain',
    tier: 'silver',
    metric: 'revisionCleared',
    target: 25,
  },
  {
    id: 'DAILY_DEVOTEE',
    title: 'Daily devotee',
    description: 'Finish 7 daily challenges',
    icon: 'lightning-bolt-outline',
    tier: 'bronze',
    metric: 'challengesDone',
    target: 7,
  },
  {
    id: 'FIRST_PAPER',
    title: 'First full paper',
    description: 'Finish a full paper under exam conditions',
    icon: 'file-document-outline',
    tier: 'bronze',
    metric: 'papersDone',
    target: 1,
  },
  {
    id: 'EXAM_READY',
    title: 'Exam ready',
    description: 'Finish 10 full papers',
    icon: 'school-outline',
    tier: 'gold',
    metric: 'papersDone',
    target: 10,
  },
  {
    id: 'BACK_TO_SOURCE',
    title: 'Back to the source',
    description: 'Finish a previous-year TG LAWCET paper',
    icon: 'history',
    tier: 'silver',
    metric: 'pyqPapersDone',
    target: 1,
  },
  {
    id: 'TOPIC_TAMER',
    title: 'Topic tamer',
    description: 'Reach Bronze mastery in 5 topics',
    icon: 'medal-outline',
    tier: 'silver',
    metric: 'masteredTopics',
    target: 5,
  },
];

export interface AchievementProgress {
  def: AchievementDef;
  earned: boolean;
  current: number;
  /** 0–1 toward the target. */
  progress: number;
}

export function evaluateAchievements(
  stats: PlayerStats,
  defs: readonly AchievementDef[] = ACHIEVEMENTS,
): AchievementProgress[] {
  return defs.map((def) => {
    const current = stats[def.metric];
    return { def, earned: current >= def.target, current, progress: Math.min(current / def.target, 1) };
  });
}

/** Achievements earned between two snapshots of the stats. */
export function newlyEarned(
  before: PlayerStats,
  after: PlayerStats,
  defs: readonly AchievementDef[] = ACHIEVEMENTS,
): AchievementDef[] {
  return defs.filter((d) => before[d.metric] < d.target && after[d.metric] >= d.target);
}

/** The unearned achievement closest to completion, to show as "next up". */
export function nextAchievement(stats: PlayerStats, defs: readonly AchievementDef[] = ACHIEVEMENTS) {
  return evaluateAchievements(stats, defs)
    .filter((a) => !a.earned)
    .sort((a, b) => b.progress - a.progress)[0];
}
