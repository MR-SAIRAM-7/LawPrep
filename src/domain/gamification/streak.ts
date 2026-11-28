/**
 * Streaks with rest-day tokens and board-exam pauses.
 *
 * - A day counts only if it had a meaningful learning action (decided by the caller).
 * - Paused days (board-exam mode) neither extend nor break the streak.
 * - A rest token earned every N streak days (capped) protects one missed day.
 * - Today never breaks the streak: the day is not over yet.
 */
import { addDays, dayRange, isWithin, type DayKey, type DayRange } from '@/lib/day';

export interface StreakRules {
  tokenEveryNDays: number;
  tokenCap: number;
}

export interface StreakResult {
  current: number;
  longest: number;
  tokensAvailable: number;
  /** Missed days that a token protected. */
  protectedDays: DayKey[];
  /** True when today already counts. */
  todayDone: boolean;
}

export function computeStreak(
  activeDays: Iterable<DayKey>,
  pausedRanges: readonly DayRange[],
  today: DayKey,
  rules: StreakRules,
): StreakResult {
  const active = new Set(activeDays);
  const empty: StreakResult = {
    current: 0,
    longest: 0,
    tokensAvailable: 0,
    protectedDays: [],
    todayDone: false,
  };
  if (active.size === 0) return empty;

  const first = [...active].sort()[0];
  if (first > today) return empty;

  let current = 0;
  let longest = 0;
  let tokens = 0;
  let sinceToken = 0;
  const protectedDays: DayKey[] = [];

  for (const day of dayRange(first, today)) {
    if (pausedRanges.some((r) => isWithin(day, r))) continue;

    if (active.has(day)) {
      current += 1;
      sinceToken += 1;
      if (rules.tokenEveryNDays > 0 && sinceToken >= rules.tokenEveryNDays) {
        tokens = Math.min(rules.tokenCap, tokens + 1);
        sinceToken = 0;
      }
    } else if (day === today) {
      // The day is not over yet.
    } else if (current > 0 && tokens > 0) {
      tokens -= 1;
      protectedDays.push(day);
    } else {
      current = 0;
      sinceToken = 0;
      tokens = 0;
    }
    longest = Math.max(longest, current);
  }

  return {
    current,
    longest,
    tokensAvailable: tokens,
    protectedDays,
    todayDone: active.has(today),
  };
}

/** Days of the last week, for a small consistency strip on Home. */
export function lastNDays(today: DayKey, n: number): DayKey[] {
  return dayRange(addDays(today, -(n - 1)), today);
}
