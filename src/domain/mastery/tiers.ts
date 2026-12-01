/**
 * Topic mastery tiers. First-exposure results are the evidence; repeats are
 * reported separately. Reading a concept card never counts as mastery.
 */
import { diffDays, toDayKey } from '@/lib/day';

import { isAnswered, isRight, type ResponseFact } from '../analytics/facts';

export const TIERS = ['NONE', 'BRONZE', 'SILVER', 'GOLD'] as const;
export type Tier = (typeof TIERS)[number];

export interface TierRule {
  minFresh: number;
  minAccuracy: number;
  minSessions: number;
}

export interface MasteryRules {
  bronze: TierRule;
  silver: TierRule;
  gold: TierRule & { minRetentionPasses: number };
  /** A retention pass is a correct answer at least this many days after first exposure. */
  retentionDelayDays: number;
}

export interface TopicEvidence {
  freshAttempted: number;
  freshCorrect: number;
  freshAccuracy: number;
  sessions: number;
  retentionPasses: number;
  repeatAttempted: number;
  repeatCorrect: number;
}

/** Builds the evidence for one topic from all of its facts (first exposures and repeats). */
export function topicEvidence(facts: readonly ResponseFact[], rules: MasteryRules): TopicEvidence {
  const fresh = facts.filter((f) => f.firstExposure && isAnswered(f));
  const repeats = facts.filter((f) => !f.firstExposure && isAnswered(f));
  const freshCorrect = fresh.filter(isRight).length;

  const firstSeen = new Map<string, number>();
  for (const f of fresh) if (f.answeredAt != null) firstSeen.set(f.questionId, f.answeredAt);

  const retained = new Set<string>();
  for (const f of repeats) {
    const t0 = firstSeen.get(f.questionId);
    if (t0 == null || f.answeredAt == null || !isRight(f)) continue;
    if (diffDays(toDayKey(t0), toDayKey(f.answeredAt)) >= rules.retentionDelayDays) {
      retained.add(f.questionId);
    }
  }

  return {
    freshAttempted: fresh.length,
    freshCorrect,
    freshAccuracy: fresh.length ? freshCorrect / fresh.length : 0,
    sessions: new Set(fresh.map((f) => f.sessionDay)).size,
    retentionPasses: retained.size,
    repeatAttempted: repeats.length,
    repeatCorrect: repeats.filter(isRight).length,
  };
}

const meets = (e: TopicEvidence, r: TierRule) =>
  e.freshAttempted >= r.minFresh && e.freshAccuracy >= r.minAccuracy && e.sessions >= r.minSessions;

export function evaluateTier(e: TopicEvidence, rules: MasteryRules): Tier {
  if (meets(e, rules.gold) && e.retentionPasses >= rules.gold.minRetentionPasses) return 'GOLD';
  if (meets(e, rules.silver)) return 'SILVER';
  if (meets(e, rules.bronze)) return 'BRONZE';
  return 'NONE';
}

/** What is still missing for the tier above the current one; every count is 0 or more. */
export interface TierGap {
  tier: Exclude<Tier, 'NONE'>;
  /** More first-exposure questions to answer. */
  fresh: number;
  /** Accuracy the first exposures must reach (0..1), or null when already reached. */
  accuracy: number | null;
  /** More separate study days. */
  sessions: number;
  /** More correct answers a week or more after first seeing the question (Gold only). */
  retention: number;
}

/** The next tier and the gap to it, or null at Gold. Lets a topic say what to do next. */
export function nextTierGap(e: TopicEvidence, rules: MasteryRules): TierGap | null {
  const current = evaluateTier(e, rules);
  const next = TIERS[TIERS.indexOf(current) + 1] as TierGap['tier'] | undefined;
  if (!next) return null;
  const rule = next === 'BRONZE' ? rules.bronze : next === 'SILVER' ? rules.silver : rules.gold;
  return {
    tier: next,
    fresh: Math.max(rule.minFresh - e.freshAttempted, 0),
    accuracy: e.freshAccuracy >= rule.minAccuracy ? null : rule.minAccuracy,
    sessions: Math.max(rule.minSessions - e.sessions, 0),
    retention: next === 'GOLD' ? Math.max(rules.gold.minRetentionPasses - e.retentionPasses, 0) : 0,
  };
}
