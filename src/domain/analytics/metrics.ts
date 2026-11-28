import { addDays, type DayKey } from '@/lib/day';

import type { SectionId, TopicId } from '../content/taxonomy';
import { CONFIDENCE_LEVELS, ERROR_TAGS, type Confidence, type ErrorTag } from '../exam/types';
import { isAnswered, isRight, isWrong, type ResponseFact } from './facts';

export interface GroupStat {
  attempted: number;
  correct: number;
  accuracy: number;
  avgTimeMs: number;
}

export interface TopicStat extends GroupStat {
  topic: TopicId;
  section: SectionId;
}

export interface SectionStat extends GroupStat {
  section: SectionId;
}

function stat(facts: readonly ResponseFact[]): GroupStat {
  const answered = facts.filter(isAnswered);
  const correct = answered.filter(isRight).length;
  const time = answered.reduce((s, f) => s + f.timeSpentMs, 0);
  return {
    attempted: answered.length,
    correct,
    accuracy: answered.length ? correct / answered.length : 0,
    avgTimeMs: answered.length ? time / answered.length : 0,
  };
}

function groupBy<K extends string>(facts: readonly ResponseFact[], key: (f: ResponseFact) => K) {
  const m = new Map<K, ResponseFact[]>();
  for (const f of facts) {
    const k = key(f);
    const list = m.get(k);
    if (list) list.push(f);
    else m.set(k, [f]);
  }
  return m;
}

export function overallStat(facts: readonly ResponseFact[]): GroupStat {
  return stat(facts);
}

export function topicStats(facts: readonly ResponseFact[]): TopicStat[] {
  return [...groupBy(facts, (f) => f.topic)].map(([topic, list]) => ({
    topic,
    section: list[0].section,
    ...stat(list),
  }));
}

export function sectionStats(facts: readonly ResponseFact[]): SectionStat[] {
  return [...groupBy(facts, (f) => f.section)].map(([section, list]) => ({
    section,
    ...stat(list),
  }));
}

export interface WeakTopicRule {
  maxAccuracy: number;
  minAttempted: number;
}

/** Topics below the accuracy threshold with enough evidence, weakest first. */
export function weakTopics(stats: readonly TopicStat[], rule: WeakTopicRule): TopicStat[] {
  return stats
    .filter((s) => s.attempted >= rule.minAttempted && s.accuracy < rule.maxAccuracy)
    .sort((a, b) => a.accuracy - b.accuracy || b.attempted - a.attempted);
}

/** All topics sorted weakest first; topics with too little evidence go last. */
export function topicsByWeakness(stats: readonly TopicStat[], minAttempted: number): TopicStat[] {
  return [...stats].sort((a, b) => {
    const aEnough = a.attempted >= minAttempted ? 0 : 1;
    const bEnough = b.attempted >= minAttempted ? 0 : 1;
    return aEnough - bEnough || a.accuracy - b.accuracy;
  });
}

/** Wrong answers that took more than `factor` × the learner's average answered time. */
export function slowAndWrong(facts: readonly ResponseFact[], factor: number): ResponseFact[] {
  const { avgTimeMs } = stat(facts);
  if (!avgTimeMs) return [];
  return facts
    .filter((f) => isWrong(f) && f.timeSpentMs > avgTimeMs * factor)
    .sort((a, b) => b.timeSpentMs - a.timeSpentMs);
}

export function errorTagMix(facts: readonly ResponseFact[]): Record<ErrorTag | 'UNTAGGED', number> {
  const mix = Object.fromEntries([...ERROR_TAGS, 'UNTAGGED'].map((t) => [t, 0])) as Record<
    ErrorTag | 'UNTAGGED',
    number
  >;
  for (const f of facts) {
    if (!isWrong(f) && isAnswered(f)) continue;
    mix[f.errorTag ?? 'UNTAGGED'] += 1;
  }
  return mix;
}

export type ConfidenceMatrix = Record<Confidence, { correct: number; wrong: number }>;

/**
 * Sure-but-wrong answers point to misconceptions (read the concept card first);
 * guess-but-right answers are lucky and should still be revised.
 */
export function confidenceMatrix(facts: readonly ResponseFact[]): ConfidenceMatrix {
  const m = Object.fromEntries(
    CONFIDENCE_LEVELS.map((c) => [c, { correct: 0, wrong: 0 }]),
  ) as ConfidenceMatrix;
  for (const f of facts) {
    if (!f.confidence || !isAnswered(f)) continue;
    if (isRight(f)) m[f.confidence].correct += 1;
    else m[f.confidence].wrong += 1;
  }
  return m;
}

export interface MockResult {
  attemptId: string;
  finishedAt: number;
  score: number;
  total: number;
  isFirstAttempt: boolean;
}

export interface TrendPoint extends MockResult {
  percent: number;
  movingAvg: number;
}

/** First-attempt mock scores (by default) in time order, with a moving average. */
export function mockTrend(
  results: readonly MockResult[],
  { window = 3, firstAttemptsOnly = true } = {},
): TrendPoint[] {
  const list = results
    .filter((r) => !firstAttemptsOnly || r.isFirstAttempt)
    .filter((r) => r.total > 0)
    .sort((a, b) => a.finishedAt - b.finishedAt);
  return list.map((r, i) => {
    const slice = list.slice(Math.max(0, i - window + 1), i + 1);
    const avg = slice.reduce((s, x) => s + x.score / x.total, 0) / slice.length;
    return { ...r, percent: r.score / r.total, movingAvg: avg };
  });
}

/** Number of distinct active days within the last `windowDays` days, ending today. */
export function activeDaysInWindow(activeDays: Iterable<DayKey>, today: DayKey, windowDays: number): number {
  const start = addDays(today, -(windowDays - 1));
  let n = 0;
  for (const d of new Set(activeDays)) if (d >= start && d <= today) n += 1;
  return n;
}
