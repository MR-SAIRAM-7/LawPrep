import type { ResponseFact } from '../analytics/facts';

/** Local-time timestamp helper so tests behave the same in every timezone. */
export const at = (y: number, m: number, d: number, h = 10, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime();

let seq = 0;

export function fact(overrides: Partial<ResponseFact> = {}): ResponseFact {
  seq += 1;
  return {
    attemptId: 'att-1',
    attemptMode: 'PRACTICE',
    sessionDay: '2026-12-01',
    questionId: `Q${seq}`,
    section: 'LAW_APTITUDE',
    topic: 'CONSTITUTION',
    selectedKey: 'A',
    correctKey: 'A',
    timeSpentMs: 30_000,
    firstExposure: true,
    answeredAt: at(2026, 12, 1),
    errorTag: null,
    confidence: null,
    ...overrides,
  };
}

/** `n` facts with `correct` of them right. */
export function facts(n: number, correct: number, overrides: Partial<ResponseFact> = {}) {
  return Array.from({ length: n }, (_, i) =>
    fact({ ...overrides, selectedKey: i < correct ? 'A' : 'B', correctKey: 'A' }),
  );
}
