import { comebackRule, levels, streakRules, xpRules } from '@/config/gamification';

import { at, fact } from '../__fixtures__/facts';
import { comebackBadge, mockBadges } from './badges';
import { levelForXp } from './levels';
import { computeStreak } from './streak';
import { deriveXp, ledgerStateFrom, totalXp, type LearningEvent } from './xp';

const response = (
  questionId: string,
  correct: boolean,
  firstExposure: boolean,
  t = at(2026, 12, 1),
): LearningEvent => ({ type: 'RESPONSE', at: t, attemptId: 'a1', questionId, correct, firstExposure });

describe('XP ledger', () => {
  it('awards first-exposure and repeat XP once', () => {
    const entries = deriveXp(
      [
        response('Q1', true, true),
        response('Q1', true, false),
        response('Q1', true, false), // same day repeat: no extra XP
        response('Q2', false, true),
      ],
      xpRules,
    );
    expect(entries.map((e) => e.key)).toEqual(['first:Q1', 'repeat:Q1:2026-12-01']);
    expect(totalXp(entries)).toBe(12);
  });

  it('is idempotent across replays (restart, offline sync, retries)', () => {
    const events = [
      response('Q1', true, true),
      { type: 'MOCK_DONE', at: 2, setId: 'S1', attemptId: 'a' } as const,
    ];
    const first = deriveXp(events, xpRules);
    const state = ledgerStateFrom(first);
    expect(deriveXp(events, xpRules, state)).toEqual([]);
  });

  it('caps practice XP per day but not milestones', () => {
    const rules = { ...xpRules, dailyPracticeCap: 25 };
    const entries = deriveXp(
      [
        response('Q1', true, true, at(2026, 12, 1, 9)),
        response('Q2', true, true, at(2026, 12, 1, 10)),
        response('Q3', true, true, at(2026, 12, 1, 11)),
        { type: 'MOCK_DONE', at: at(2026, 12, 1, 12), setId: 'S1', attemptId: 'm1' },
        response('Q4', true, true, at(2026, 12, 2, 9)),
      ],
      rules,
    );
    expect(entries.map((e) => [e.key, e.amount])).toEqual([
      ['first:Q1', 10],
      ['first:Q2', 10],
      ['first:Q3', 5],
      ['mock:S1', 100],
      ['first:Q4', 10],
    ]);
    expect(entries[2].baseAmount).toBe(10);
  });

  it('awards a full mock only once per paper', () => {
    const entries = deriveXp(
      [
        { type: 'MOCK_DONE', at: 1, setId: 'S1', attemptId: 'm1' },
        { type: 'MOCK_DONE', at: 2, setId: 'S1', attemptId: 'm2' },
      ],
      xpRules,
    );
    expect(entries).toHaveLength(1);
  });

  it('awards the three-day challenge bonus on each completed run of three', () => {
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
    const entries = deriveXp(
      days.map((day, i) => ({ type: 'CHALLENGE_DONE', at: i, day }) as const),
      xpRules,
    );
    expect(entries.filter((e) => e.reason === 'CHALLENGE_STREAK').map((e) => e.day)).toEqual([
      '2026-12-03',
      '2026-12-06',
    ]);
  });

  it('awards revision clears once per due cycle and tags once per response', () => {
    const entries = deriveXp(
      [
        { type: 'REVISION_CLEARED', at: 1, questionId: 'Q1', cycle: 'Q1:1:2026-12-02' },
        { type: 'REVISION_CLEARED', at: 2, questionId: 'Q1', cycle: 'Q1:1:2026-12-02' },
        { type: 'ERROR_TAGGED', at: 3, attemptId: 'a', questionId: 'Q1' },
        { type: 'ERROR_TAGGED', at: 4, attemptId: 'a', questionId: 'Q1' },
      ],
      xpRules,
    );
    expect(entries.map((e) => e.amount)).toEqual([15, 3]);
  });
});

describe('streaks', () => {
  it('counts consecutive meaningful days and does not break on today', () => {
    const r = computeStreak(['2026-12-01', '2026-12-02', '2026-12-03'], [], '2026-12-04', streakRules);
    expect(r).toMatchObject({ current: 3, longest: 3, todayDone: false });
  });

  it('breaks on a missed day without tokens', () => {
    const r = computeStreak(['2026-12-01', '2026-12-02', '2026-12-04'], [], '2026-12-04', streakRules);
    expect(r).toMatchObject({ current: 1, longest: 2 });
  });

  it('earns a token every 7 days and uses it on a missed day', () => {
    const active = ['01', '02', '03', '04', '05', '06', '07', '09'].map((d) => `2026-12-${d}`);
    const r = computeStreak(active, [], '2026-12-09', streakRules);
    expect(r.current).toBe(8);
    expect(r.protectedDays).toEqual(['2026-12-08']);
    expect(r.tokensAvailable).toBe(0);
  });

  it('pauses for board-exam mode without breaking or extending', () => {
    const r = computeStreak(
      ['2027-02-08', '2027-02-09', '2027-03-21'],
      [{ start: '2027-02-10', end: '2027-03-20' }],
      '2027-03-21',
      streakRules,
    );
    expect(r.current).toBe(3);
  });

  it('caps tokens', () => {
    const active = Array.from({ length: 35 }, (_, i) => {
      const d = new Date(2026, 11, 1 + i);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    const r = computeStreak(active, [], active[active.length - 1], streakRules);
    expect(r.tokensAvailable).toBe(streakRules.tokenCap);
  });
});

describe('levels', () => {
  it('maps XP to fictional ranks with progress', () => {
    expect(levelForXp(0, levels).level.title).toBe('Law Aspirant');
    const mid = levelForXp(1000, levels);
    expect(mid.level.title).toBe('Courtroom Explorer');
    expect(mid.progress).toBeCloseTo(0.5);
    const top = levelForXp(50_000, levels);
    expect(top.next).toBeNull();
    expect(top.progress).toBe(1);
  });

  it('never uses real professional titles', () => {
    expect(levels.some((l) => /advocate|judge/i.test(l.title))).toBe(false);
  });
});

describe('badges', () => {
  it('awards mock badges from a completed full mock', () => {
    const ids = mockBadges(
      {
        attemptId: 'm1',
        totalQuestions: 120,
        attempted: 120,
        carelessTagged: 0,
        wrong: 30,
        isFullMock: true,
      },
      true,
    ).map((b) => b.badgeId);
    expect(ids).toEqual(['FIRST_FULL_MOCK', 'NO_BLANKS', 'CAREFUL']);
  });

  it('awards Comeback only with a weak baseline and strong fresh evidence across sessions', () => {
    const baseline = Array.from({ length: 10 }, (_, i) =>
      fact({ selectedKey: i < 3 ? 'A' : 'B', answeredAt: i, sessionDay: '2026-12-01' }),
    );
    const later = Array.from({ length: 15 }, (_, i) =>
      fact({
        selectedKey: i < 13 ? 'A' : 'B',
        answeredAt: 100 + i,
        sessionDay: i < 8 ? '2026-12-10' : '2026-12-12',
      }),
    );
    expect(comebackBadge('CONSTITUTION', [...baseline, ...later], comebackRule)?.badgeId).toBe('COMEBACK');
    expect(comebackBadge('CONSTITUTION', [...baseline, ...later.slice(0, 10)], comebackRule)).toBeNull();
    const oneSession = later.map((f) => ({ ...f, sessionDay: '2026-12-10' }));
    expect(comebackBadge('CONSTITUTION', [...baseline, ...oneSession], comebackRule)).toBeNull();
  });
});
