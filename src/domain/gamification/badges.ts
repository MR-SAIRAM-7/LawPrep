/**
 * Behaviour-based badges. Every rule is reproducible from saved history and
 * records the evidence it used.
 */
import { isAnswered, isRight, type ResponseFact } from '../analytics/facts';

export type BadgeId = 'FIRST_FULL_MOCK' | 'NO_BLANKS' | 'CAREFUL' | 'COMEBACK';

export interface BadgeAward {
  badgeId: BadgeId;
  /** Unique per award, e.g. `NO_BLANKS:<attemptId>` or `COMEBACK:CONSTITUTION`. */
  key: string;
  evidence: Record<string, number | string>;
}

export interface CompletedMock {
  attemptId: string;
  totalQuestions: number;
  attempted: number;
  carelessTagged: number;
  wrong: number;
  isFullMock: boolean;
}

export function mockBadges(mock: CompletedMock, isFirstFullMock: boolean): BadgeAward[] {
  const out: BadgeAward[] = [];
  if (mock.isFullMock && isFirstFullMock) {
    out.push({
      badgeId: 'FIRST_FULL_MOCK',
      key: 'FIRST_FULL_MOCK',
      evidence: { attemptId: mock.attemptId },
    });
  }
  if (mock.isFullMock && mock.totalQuestions > 0 && mock.attempted === mock.totalQuestions) {
    out.push({
      badgeId: 'NO_BLANKS',
      key: `NO_BLANKS:${mock.attemptId}`,
      evidence: { attempted: mock.attempted, total: mock.totalQuestions },
    });
  }
  if (mock.isFullMock && mock.carelessTagged === 0 && mock.attempted > 0) {
    out.push({
      badgeId: 'CAREFUL',
      key: `CAREFUL:${mock.attemptId}`,
      evidence: { wrong: mock.wrong, sample: mock.attempted },
    });
  }
  return out;
}

export interface ComebackRule {
  baselineMaxAccuracy: number;
  baselineMinAttempted: number;
  targetAccuracy: number;
  minFreshAfter: number;
  minSessionsAfter: number;
}

/**
 * Comeback: a topic that was weak on its first `baselineMinAttempted` fresh questions
 * later exceeds `targetAccuracy` on enough fresh questions across several sessions.
 * `facts` must be the topic's first-exposure facts.
 */
export function comebackBadge(
  topic: string,
  facts: readonly ResponseFact[],
  rule: ComebackRule,
): BadgeAward | null {
  const answered = facts
    .filter((f) => f.firstExposure && isAnswered(f))
    .sort((a, b) => (a.answeredAt ?? 0) - (b.answeredAt ?? 0));
  if (answered.length < rule.baselineMinAttempted + rule.minFreshAfter) return null;

  const baseline = answered.slice(0, rule.baselineMinAttempted);
  const baselineAcc = baseline.filter(isRight).length / baseline.length;
  if (baselineAcc >= rule.baselineMaxAccuracy) return null;

  const after = answered.slice(rule.baselineMinAttempted);
  const recent = after.slice(-Math.max(rule.minFreshAfter, 1));
  const recentAcc = recent.filter(isRight).length / recent.length;
  const sessions = new Set(recent.map((f) => f.sessionDay)).size;
  if (recentAcc <= rule.targetAccuracy || sessions < rule.minSessionsAfter) return null;

  return {
    badgeId: 'COMEBACK',
    key: `COMEBACK:${topic}`,
    evidence: {
      topic,
      baselineAccuracy: Math.round(baselineAcc * 100),
      recentAccuracy: Math.round(recentAcc * 100),
      sample: recent.length,
      sessions,
    },
  };
}
