import { fact, facts } from '../__fixtures__/facts';
import { inScope } from './facts';
import {
  activeDaysInWindow,
  confidenceMatrix,
  errorTagMix,
  mockTrend,
  sectionStats,
  slowAndWrong,
  topicStats,
  topicsByWeakness,
  weakTopics,
} from './metrics';

describe('analytics', () => {
  it('separates first exposures from repeats', () => {
    const all = [fact({ firstExposure: true }), fact({ firstExposure: false })];
    expect(inScope(all, 'FIRST')).toHaveLength(1);
    expect(inScope(all, 'ALL')).toHaveLength(2);
  });

  it('computes topic and section accuracy, ignoring unanswered', () => {
    const list = [
      ...facts(10, 4, { topic: 'CONSTITUTION' }),
      ...facts(10, 9, { topic: 'TORTS' }),
      fact({ topic: 'TORTS', selectedKey: null }),
      ...facts(4, 1, { topic: 'HISTORY', section: 'GK_MA' }),
    ];
    const stats = topicStats(list);
    const constitution = stats.find((s) => s.topic === 'CONSTITUTION')!;
    expect(constitution).toMatchObject({ attempted: 10, correct: 4, accuracy: 0.4 });
    expect(stats.find((s) => s.topic === 'TORTS')!.attempted).toBe(10);

    const sections = sectionStats(list);
    expect(sections.find((s) => s.section === 'LAW_APTITUDE')!.attempted).toBe(20);

    // HISTORY is weaker but has too few attempts to count as "weak".
    const weak = weakTopics(stats, { maxAccuracy: 0.5, minAttempted: 10 });
    expect(weak.map((w) => w.topic)).toEqual(['CONSTITUTION']);
    expect(topicsByWeakness(stats, 10).map((w) => w.topic)).toEqual(['CONSTITUTION', 'TORTS', 'HISTORY']);
  });

  it('finds slow wrong answers', () => {
    const list = [
      fact({ timeSpentMs: 10_000 }),
      fact({ timeSpentMs: 10_000 }),
      fact({ timeSpentMs: 10_000 }),
      fact({ timeSpentMs: 90_000, selectedKey: 'B' }),
    ];
    // average = 30s, threshold = 45s
    expect(slowAndWrong(list, 1.5)).toHaveLength(1);
  });

  it('builds the error-tag mix over wrong and skipped answers', () => {
    const mix = errorTagMix([
      fact({ selectedKey: 'B', errorTag: 'CARELESS' }),
      fact({ selectedKey: 'B' }),
      fact({ selectedKey: null, errorTag: 'TIME' }),
      fact({ selectedKey: 'A' }),
    ]);
    expect(mix).toEqual({ DIDNT_KNOW: 0, CARELESS: 1, TIME: 1, GUESSED: 0, UNTAGGED: 1 });
  });

  it('builds the confidence matrix', () => {
    const m = confidenceMatrix([
      fact({ confidence: 'SURE', selectedKey: 'B' }),
      fact({ confidence: 'SURE' }),
      fact({ confidence: 'GUESS' }),
      fact({ confidence: null }),
    ]);
    expect(m.SURE).toEqual({ correct: 1, wrong: 1 });
    expect(m.GUESS).toEqual({ correct: 1, wrong: 0 });
    expect(m.UNSURE).toEqual({ correct: 0, wrong: 0 });
  });

  it('builds a first-attempt trend with a moving average', () => {
    const trend = mockTrend(
      [
        { attemptId: 'a', finishedAt: 1, score: 60, total: 120, isFirstAttempt: true },
        { attemptId: 'b', finishedAt: 2, score: 110, total: 120, isFirstAttempt: false },
        { attemptId: 'c', finishedAt: 3, score: 72, total: 120, isFirstAttempt: true },
      ],
      { window: 2 },
    );
    expect(trend.map((t) => t.attemptId)).toEqual(['a', 'c']);
    expect(trend[1].movingAvg).toBeCloseTo(0.55);
  });

  it('counts active days in a window', () => {
    // The 7-day window ending 7 Dec is 1–7 Dec; 30 Nov falls outside it.
    expect(
      activeDaysInWindow(
        ['2026-11-30', '2026-12-01', '2026-12-05', '2026-12-07', '2026-12-07'],
        '2026-12-07',
        7,
      ),
    ).toBe(3);
  });
});
