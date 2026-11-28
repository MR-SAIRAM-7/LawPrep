/**
 * XP ledger derivation.
 *
 * XP is never a manually incremented counter. Learning events (responses, cleared
 * revision items, completed challenges and mocks) are turned into ledger entries
 * with unique keys, so the same action can never be rewarded twice — not after a
 * restart, an offline replay or a duplicate callback. Totals can be recomputed
 * from history whenever the rules change.
 */
import { addDays, toDayKey, type DayKey } from '@/lib/day';

export interface XpRules {
  version: number;
  firstExposureCorrect: number;
  repeatCorrect: number;
  revisionCleared: number;
  errorTagged: number;
  dailyChallengeDone: number;
  fullMockDone: number;
  challengeStreakBonus: number;
  /** Consecutive challenge days needed for the bonus. */
  challengeStreakDays: number;
  /** Cap on PRACTICE-category XP per day. Milestones sit outside the cap. */
  dailyPracticeCap: number;
}

export type LearningEvent =
  | {
      type: 'RESPONSE';
      at: number;
      attemptId: string;
      questionId: string;
      correct: boolean;
      firstExposure: boolean;
    }
  | { type: 'REVISION_CLEARED'; at: number; questionId: string; cycle: string }
  | { type: 'ERROR_TAGGED'; at: number; attemptId: string; questionId: string }
  | { type: 'CHALLENGE_DONE'; at: number; day: DayKey }
  | { type: 'MOCK_DONE'; at: number; setId: string; attemptId: string };

export type XpCategory = 'PRACTICE' | 'MILESTONE';

export interface XpEntry {
  /** Unique idempotency key. */
  key: string;
  amount: number;
  /** Amount before the daily cap was applied. */
  baseAmount: number;
  category: XpCategory;
  day: DayKey;
  at: number;
  ruleVersion: number;
  reason: LearningEvent['type'] | 'CHALLENGE_STREAK';
}

/** State carried between incremental runs (rebuilt from the ledger). */
export interface XpLedgerState {
  keys: Set<string>;
  practiceByDay: Map<DayKey, number>;
  challengeDays: Set<DayKey>;
}

export function emptyLedgerState(): XpLedgerState {
  return { keys: new Set(), practiceByDay: new Map(), challengeDays: new Set() };
}

export function ledgerStateFrom(entries: readonly XpEntry[]): XpLedgerState {
  const state = emptyLedgerState();
  for (const e of entries) {
    state.keys.add(e.key);
    if (e.category === 'PRACTICE') {
      state.practiceByDay.set(e.day, (state.practiceByDay.get(e.day) ?? 0) + e.amount);
    }
    if (e.reason === 'CHALLENGE_DONE') state.challengeDays.add(e.day);
  }
  return state;
}

interface Candidate {
  key: string;
  amount: number;
  category: XpCategory;
  reason: XpEntry['reason'];
}

function candidatesFor(e: LearningEvent, day: DayKey, rules: XpRules): Candidate[] {
  switch (e.type) {
    case 'RESPONSE':
      if (!e.correct) return [];
      return e.firstExposure
        ? [
            {
              key: `first:${e.questionId}`,
              amount: rules.firstExposureCorrect,
              category: 'PRACTICE',
              reason: e.type,
            },
          ]
        : [
            {
              key: `repeat:${e.questionId}:${day}`,
              amount: rules.repeatCorrect,
              category: 'PRACTICE',
              reason: e.type,
            },
          ];
    case 'REVISION_CLEARED':
      return [
        {
          key: `revision:${e.cycle}`,
          amount: rules.revisionCleared,
          category: 'PRACTICE',
          reason: e.type,
        },
      ];
    case 'ERROR_TAGGED':
      return [
        {
          key: `tag:${e.attemptId}:${e.questionId}`,
          amount: rules.errorTagged,
          category: 'PRACTICE',
          reason: e.type,
        },
      ];
    case 'CHALLENGE_DONE':
      return [
        {
          key: `challenge:${e.day}`,
          amount: rules.dailyChallengeDone,
          category: 'MILESTONE',
          reason: e.type,
        },
      ];
    case 'MOCK_DONE':
      return [{ key: `mock:${e.setId}`, amount: rules.fullMockDone, category: 'MILESTONE', reason: e.type }];
  }
}

function consecutiveRun(days: Set<DayKey>, endDay: DayKey): number {
  let n = 0;
  while (days.has(addDays(endDay, -n))) n += 1;
  return n;
}

/**
 * Derives new ledger entries from events. Pass the current ledger state for
 * incremental awarding, or omit it to recompute everything from scratch.
 * The state object is updated in place.
 */
export function deriveXp(
  events: readonly LearningEvent[],
  rules: XpRules,
  state: XpLedgerState = emptyLedgerState(),
): XpEntry[] {
  const out: XpEntry[] = [];
  const sorted = [...events].sort((a, b) => a.at - b.at);

  for (const e of sorted) {
    const day = e.type === 'CHALLENGE_DONE' ? e.day : toDayKey(e.at);
    const candidates = candidatesFor(e, day, rules);

    if (e.type === 'CHALLENGE_DONE' && !state.challengeDays.has(day)) {
      state.challengeDays.add(day);
      const run = consecutiveRun(state.challengeDays, day);
      if (rules.challengeStreakDays > 0 && run % rules.challengeStreakDays === 0) {
        candidates.push({
          key: `challenge-streak:${day}`,
          amount: rules.challengeStreakBonus,
          category: 'MILESTONE',
          reason: 'CHALLENGE_STREAK',
        });
      }
    }

    for (const c of candidates) {
      if (state.keys.has(c.key)) continue;
      let amount = c.amount;
      if (c.category === 'PRACTICE') {
        const used = state.practiceByDay.get(day) ?? 0;
        amount = Math.max(0, Math.min(c.amount, rules.dailyPracticeCap - used));
        state.practiceByDay.set(day, used + amount);
      }
      state.keys.add(c.key);
      out.push({
        key: c.key,
        amount,
        baseAmount: c.amount,
        category: c.category,
        day,
        at: e.at,
        ruleVersion: rules.version,
        reason: c.reason,
      });
    }
  }
  return out;
}

export function totalXp(entries: readonly XpEntry[]): number {
  return entries.reduce((s, e) => s + e.amount, 0);
}
