import { masteryRules } from '@/config/learning';

import { at, fact } from '../__fixtures__/facts';
import type { ResponseFact } from '../analytics/facts';
import { evaluateTier, nextTierGap, topicEvidence } from './tiers';

function freshSet(n: number, correct: number, days: string[]): ResponseFact[] {
  return Array.from({ length: n }, (_, i) =>
    fact({
      questionId: `T${i}`,
      selectedKey: i < correct ? 'A' : 'B',
      sessionDay: days[i % days.length],
      answeredAt: at(2026, 12, 1),
    }),
  );
}

describe('mastery tiers', () => {
  it('needs at least 10 fresh questions for Bronze', () => {
    expect(evaluateTier(topicEvidence(freshSet(9, 9, ['2026-12-01']), masteryRules), masteryRules)).toBe(
      'NONE',
    );
    expect(evaluateTier(topicEvidence(freshSet(10, 7, ['2026-12-01']), masteryRules), masteryRules)).toBe(
      'BRONZE',
    );
  });

  it('needs more questions and multiple sessions for Silver', () => {
    const oneDay = freshSet(30, 25, ['2026-12-01']);
    expect(evaluateTier(topicEvidence(oneDay, masteryRules), masteryRules)).toBe('BRONZE');
    const threeDays = freshSet(30, 25, ['2026-12-01', '2026-12-03', '2026-12-05']);
    expect(evaluateTier(topicEvidence(threeDays, masteryRules), masteryRules)).toBe('SILVER');
  });

  it('needs delayed retention for Gold, and repeats do not count as fresh', () => {
    const days = ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07'];
    const fresh = freshSet(40, 36, days);
    expect(evaluateTier(topicEvidence(fresh, masteryRules), masteryRules)).toBe('SILVER');

    const retention = ['T0', 'T1', 'T2'].map((id) =>
      fact({ questionId: id, firstExposure: false, answeredAt: at(2026, 12, 9) }),
    );
    const evidence = topicEvidence([...fresh, ...retention], masteryRules);
    expect(evidence.freshAttempted).toBe(40);
    expect(evidence.repeatAttempted).toBe(3);
    expect(evidence.retentionPasses).toBe(3);
    expect(evaluateTier(evidence, masteryRules)).toBe('GOLD');
  });

  it('does not count a retry within the delay as retention', () => {
    const fresh = freshSet(10, 10, ['2026-12-01']);
    const quickRetry = fact({ questionId: 'T0', firstExposure: false, answeredAt: at(2026, 12, 3) });
    expect(topicEvidence([...fresh, quickRetry], masteryRules).retentionPasses).toBe(0);
  });

  it('says what is missing for the next tier', () => {
    const start = nextTierGap(topicEvidence(freshSet(4, 2, ['2026-12-01']), masteryRules), masteryRules);
    expect(start).toEqual({ tier: 'BRONZE', fresh: 6, accuracy: 0.6, sessions: 0, retention: 0 });

    const bronze = nextTierGap(topicEvidence(freshSet(12, 10, ['2026-12-01']), masteryRules), masteryRules);
    expect(bronze).toEqual({ tier: 'SILVER', fresh: 13, accuracy: null, sessions: 2, retention: 0 });

    const days = ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07'];
    const silver = nextTierGap(topicEvidence(freshSet(40, 36, days), masteryRules), masteryRules);
    expect(silver).toEqual({ tier: 'GOLD', fresh: 0, accuracy: null, sessions: 0, retention: 3 });
  });

  it('has no next tier at Gold', () => {
    const days = ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07'];
    const retention = ['T0', 'T1', 'T2'].map((id) =>
      fact({ questionId: id, firstExposure: false, answeredAt: at(2026, 12, 9) }),
    );
    const evidence = topicEvidence([...freshSet(40, 36, days), ...retention], masteryRules);
    expect(nextTierGap(evidence, masteryRules)).toBeNull();
  });
});
