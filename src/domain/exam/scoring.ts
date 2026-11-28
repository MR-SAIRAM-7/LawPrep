/**
 * Scoring. Correctness is always computed from the *current* answer key, so fixing
 * a wrong key later automatically corrects old results.
 */
import type { ScorableQuestion, ScorableResponse } from './types';

export interface Tally {
  total: number;
  attempted: number;
  correct: number;
  wrong: number;
  unanswered: number;
  /** correct / attempted (0 when nothing attempted) */
  accuracy: number;
  /** attempted / total (0 when total is 0) */
  attemptRate: number;
  timeMs: number;
}

export interface ScoreReport {
  overall: Tally;
  bySection: Record<string, Tally>;
  byTopic: Record<string, Tally>;
}

export function isCorrect(selectedKey: string | null | undefined, correctKey: string): boolean {
  return selectedKey != null && selectedKey === correctKey;
}

export function emptyTally(): Tally {
  return {
    total: 0,
    attempted: 0,
    correct: 0,
    wrong: 0,
    unanswered: 0,
    accuracy: 0,
    attemptRate: 0,
    timeMs: 0,
  };
}

function finalize(t: Tally): Tally {
  return {
    ...t,
    accuracy: t.attempted ? t.correct / t.attempted : 0,
    attemptRate: t.total ? t.attempted / t.total : 0,
  };
}

function add(t: Tally, answered: boolean, correct: boolean, timeMs: number) {
  t.total += 1;
  t.timeMs += timeMs;
  if (!answered) {
    t.unanswered += 1;
    return;
  }
  t.attempted += 1;
  if (correct) t.correct += 1;
  else t.wrong += 1;
}

/**
 * Scores an attempt. Questions without a response count as unanswered.
 * Marks per question default to 1 and negative marking to 0 (LAWCET pattern).
 */
export function scoreAttempt(
  questions: readonly ScorableQuestion[],
  responses: readonly ScorableResponse[],
): ScoreReport {
  const byQuestion = new Map(responses.map((r) => [r.questionId, r]));
  const overall = emptyTally();
  const bySection: Record<string, Tally> = {};
  const byTopic: Record<string, Tally> = {};

  for (const q of questions) {
    const r = byQuestion.get(q.id);
    const answered = r?.selectedKey != null;
    const correct = isCorrect(r?.selectedKey, q.correctKey);
    const time = r?.timeSpentMs ?? 0;
    add(overall, answered, correct, time);
    add((bySection[q.section] ??= emptyTally()), answered, correct, time);
    add((byTopic[q.topic] ??= emptyTally()), answered, correct, time);
  }

  return {
    overall: finalize(overall),
    bySection: Object.fromEntries(Object.entries(bySection).map(([k, v]) => [k, finalize(v)])),
    byTopic: Object.fromEntries(Object.entries(byTopic).map(([k, v]) => [k, finalize(v)])),
  };
}

/** Score with optional negative marking, for exam profiles that use it. */
export function markedScore(tally: Tally, negativePerWrong = 0): number {
  return tally.correct - tally.wrong * negativePerWrong;
}
