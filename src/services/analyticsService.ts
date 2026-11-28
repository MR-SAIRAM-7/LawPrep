/** Assembles Progress-screen data from repository facts and pure domain metrics. */
import { learningConfig, masteryRules } from '@/config/learning';
import { inScope, type FactScope, type ResponseFact } from '@/domain/analytics/facts';
import {
  activeDaysInWindow,
  confidenceMatrix,
  errorTagMix,
  mockTrend,
  overallStat,
  sectionStats,
  slowAndWrong,
  topicStats,
  topicsByWeakness,
  weakTopics,
  type TopicStat,
} from '@/domain/analytics/metrics';
import type { TopicId } from '@/domain/content/taxonomy';
import { evaluateTier, topicEvidence, type Tier, type TopicEvidence } from '@/domain/mastery/tiers';
import { toDayKey } from '@/lib/day';
import { analyticsRepo } from '@/repositories/analyticsRepo';

export interface TopicProgress extends TopicStat {
  tier: Tier;
  evidence: TopicEvidence;
}

export function buildProgress(allFacts: readonly ResponseFact[], scope: FactScope) {
  const facts = inScope(allFacts, scope);
  const topics = topicStats(facts);
  const byTopic = new Map<string, ResponseFact[]>();
  for (const f of allFacts) {
    const list = byTopic.get(f.topic);
    if (list) list.push(f);
    else byTopic.set(f.topic, [f]);
  }
  const topicProgress: TopicProgress[] = topicsByWeakness(topics, learningConfig.weakTopic.minAttempted).map(
    (t) => {
      const evidence = topicEvidence(byTopic.get(t.topic) ?? [], masteryRules);
      return { ...t, evidence, tier: evaluateTier(evidence, masteryRules) };
    },
  );
  const today = toDayKey();
  const activeDays = analyticsRepo.activeDays();

  return {
    scope,
    overall: overallStat(facts),
    sections: sectionStats(facts),
    topics: topicProgress,
    weak: weakTopics(topics, learningConfig.weakTopic),
    slowWrong: slowAndWrong(facts, learningConfig.slowAndWrongFactor),
    errorTags: errorTagMix(facts),
    confidence: confidenceMatrix(facts),
    trend: mockTrend(analyticsRepo.mockResults(), {
      window: learningConfig.trendWindow,
      firstAttemptsOnly: scope === 'FIRST',
    }),
    consistency: {
      last7: activeDaysInWindow(activeDays, today, 7),
      last30: activeDaysInWindow(activeDays, today, 30),
    },
  };
}

export type Progress = ReturnType<typeof buildProgress>;

export const analyticsService = {
  progress(scope: FactScope = 'FIRST'): Progress {
    return buildProgress(analyticsRepo.facts(), scope);
  },

  /** Topics to favour in the daily challenge and on Home. */
  focusTopics(limit = 3): TopicId[] {
    const facts = inScope(analyticsRepo.facts(), 'FIRST');
    return weakTopics(topicStats(facts), learningConfig.weakTopic)
      .slice(0, limit)
      .map((t) => t.topic);
  },

  /** Topics at Bronze mastery or better (for achievements). */
  masteredTopicCount(): number {
    const byTopic = new Map<TopicId, ResponseFact[]>();
    for (const f of analyticsRepo.facts()) byTopic.set(f.topic, [...(byTopic.get(f.topic) ?? []), f]);
    let n = 0;
    for (const facts of byTopic.values()) {
      if (evaluateTier(topicEvidence(facts, masteryRules), masteryRules) !== 'NONE') n += 1;
    }
    return n;
  },

  topicProgress(topic: TopicId): TopicProgress | undefined {
    const facts = analyticsRepo.facts().filter((f) => f.topic === topic);
    if (facts.length === 0) return undefined;
    const [stat] = topicStats(inScope(facts, 'FIRST'));
    const evidence = topicEvidence(facts, masteryRules);
    return stat ? { ...stat, evidence, tier: evaluateTier(evidence, masteryRules) } : undefined;
  },
};
