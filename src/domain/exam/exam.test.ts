import { at } from '../__fixtures__/facts';
import { pacingCheckpoints } from './pacing';
import { paletteCounts, paletteState, submitSummary, type PaletteInput } from './palette';
import { isCorrect, markedScore, scoreAttempt } from './scoring';
import { formatClock, formatDuration, isExpired, remainingMs, sectionTestDurationMs } from './timer';
import type { ScorableQuestion } from './types';

const questions: ScorableQuestion[] = [
  { id: 'q1', section: 'GK_MA', topic: 'HISTORY', correctKey: 'A' },
  { id: 'q2', section: 'GK_MA', topic: 'HISTORY', correctKey: 'B' },
  { id: 'q3', section: 'LAW_APTITUDE', topic: 'CONSTITUTION', correctKey: 'C' },
  { id: 'q4', section: 'LAW_APTITUDE', topic: 'TORTS', correctKey: 'D' },
];

describe('scoring', () => {
  it('scores correct, wrong and unanswered', () => {
    const report = scoreAttempt(questions, [
      { questionId: 'q1', selectedKey: 'A', timeSpentMs: 1000 },
      { questionId: 'q2', selectedKey: 'C', timeSpentMs: 2000 },
      { questionId: 'q3', selectedKey: null, timeSpentMs: 500 },
    ]);
    expect(report.overall).toMatchObject({
      total: 4,
      attempted: 2,
      correct: 1,
      wrong: 1,
      unanswered: 2,
      accuracy: 0.5,
      attemptRate: 0.5,
      timeMs: 3500,
    });
    expect(report.bySection.GK_MA).toMatchObject({ total: 2, correct: 1, wrong: 1 });
    expect(report.bySection.LAW_APTITUDE).toMatchObject({ total: 2, unanswered: 2, accuracy: 0 });
    expect(report.byTopic.TORTS.total).toBe(1);
  });

  it('uses the current key, so a corrected key re-scores old answers', () => {
    const responses = [{ questionId: 'q1', selectedKey: 'B', timeSpentMs: 0 }];
    expect(scoreAttempt(questions, responses).overall.correct).toBe(0);
    const corrected = questions.map((q) => (q.id === 'q1' ? { ...q, correctKey: 'B' } : q));
    expect(scoreAttempt(corrected, responses).overall.correct).toBe(1);
  });

  it('treats null as not correct', () => {
    expect(isCorrect(null, 'A')).toBe(false);
  });

  it('supports negative marking when a profile needs it', () => {
    const t = scoreAttempt(questions, [
      { questionId: 'q1', selectedKey: 'A', timeSpentMs: 0 },
      { questionId: 'q2', selectedKey: 'A', timeSpentMs: 0 },
    ]).overall;
    expect(markedScore(t)).toBe(1);
    expect(markedScore(t, 0.25)).toBe(0.75);
  });
});

describe('timer', () => {
  const durationMs = 90 * 60_000;
  const startedAt = at(2026, 12, 1, 10);
  const deadlineAt = startedAt + durationMs;

  it('derives remaining time from the deadline', () => {
    expect(remainingMs({ deadlineAt, durationMs, now: startedAt + 60_000 })).toBe(durationMs - 60_000);
  });

  it('never goes below zero or above the full duration', () => {
    expect(remainingMs({ deadlineAt, durationMs, now: deadlineAt + 5000 })).toBe(0);
    // Clock moved backwards by an hour before the test started.
    expect(remainingMs({ deadlineAt, durationMs, now: startedAt - 3_600_000 })).toBe(durationMs);
    expect(isExpired({ deadlineAt, durationMs, now: deadlineAt })).toBe(true);
  });

  it('formats clocks and durations', () => {
    expect(formatClock(65_000)).toBe('01:05');
    expect(formatClock(90 * 60_000)).toBe('1:30:00');
    expect(formatClock(-1)).toBe('00:00');
    expect(formatClock(1)).toBe('00:01');
    expect(formatDuration(45_000)).toBe('45s');
    expect(formatDuration(72 * 60_000)).toBe('1h 12m');
  });

  it('computes proportional section test time', () => {
    expect(sectionTestDurationMs(20, 45)).toBe(15 * 60_000);
  });
});

describe('palette', () => {
  it('maps response state to palette state', () => {
    expect(paletteState(undefined)).toBe('NOT_VISITED');
    expect(paletteState({ visited: true, flagged: false, selectedKey: null })).toBe('NOT_ANSWERED');
    expect(paletteState({ visited: true, flagged: false, selectedKey: 'A' })).toBe('ANSWERED');
    expect(paletteState({ visited: true, flagged: true, selectedKey: null })).toBe('MARKED');
    expect(paletteState({ visited: true, flagged: true, selectedKey: 'B' })).toBe('ANSWERED_AND_MARKED');
  });

  it('counts states and builds the submit summary', () => {
    const map = new Map<string, PaletteInput>([
      ['q1', { visited: true, flagged: false, selectedKey: 'A' }],
      ['q2', { visited: true, flagged: true, selectedKey: null }],
      ['q3', { visited: true, flagged: true, selectedKey: 'C' }],
    ]);
    const ids = ['q1', 'q2', 'q3', 'q4'];
    expect(paletteCounts(ids, map)).toEqual({
      NOT_VISITED: 1,
      NOT_ANSWERED: 0,
      ANSWERED: 1,
      MARKED: 1,
      ANSWERED_AND_MARKED: 1,
    });
    expect(submitSummary(ids, map)).toEqual({ total: 4, answered: 2, unanswered: 2, marked: 2 });
  });
});

describe('pacing', () => {
  it('compares answered counts with an even pace', () => {
    const startedAt = at(2026, 12, 1, 10);
    const minute = 60_000;
    const firstAnsweredAt = [
      ...Array.from({ length: 30 }, (_, i) => startedAt + i * minute), // 30 by minute 29
      ...Array.from({ length: 50 }, (_, i) => startedAt + 31 * minute + i * 30_000), // 50 more by ~56
    ];
    const result = pacingCheckpoints({
      startedAt,
      durationMs: 90 * minute,
      totalQuestions: 120,
      firstAnsweredAt,
    });
    expect(result).toEqual([
      { minute: 30, answered: 30, target: 40, delta: -10 },
      { minute: 60, answered: 80, target: 80, delta: 0 },
    ]);
  });
});
