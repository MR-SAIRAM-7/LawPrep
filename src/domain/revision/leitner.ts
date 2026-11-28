/**
 * Spaced revision using Leitner boxes. Wrong, skipped and bookmarked questions
 * come back after 1, 3, 7 and 14 days. Correct moves an item up a box; wrong
 * sends it back to box 1. Clearing the last box closes the item.
 */
import { addDays, type DayKey } from '@/lib/day';

export type RevisionOrigin = 'WRONG' | 'SKIPPED' | 'BOOKMARK' | 'MANUAL';
export type RevisionStatus = 'OPEN' | 'CLOSED';

export interface RevisionItem {
  questionId: string;
  /** 1-based box index */
  box: number;
  dueDay: DayKey;
  status: RevisionStatus;
  origin: RevisionOrigin;
  createdDay: DayKey;
  lastReviewedDay: DayKey | null;
  /** Times the item has been sent back to box 1 after entering the queue. */
  lapses: number;
}

export const DEFAULT_INTERVALS_DAYS: readonly number[] = [1, 3, 7, 14];

/** Adds an item, or resets an existing one to box 1 (a new mistake restarts the cycle). */
export function enqueue(
  existing: RevisionItem | undefined,
  questionId: string,
  origin: RevisionOrigin,
  today: DayKey,
  intervals: readonly number[] = DEFAULT_INTERVALS_DAYS,
): RevisionItem {
  if (existing && existing.status === 'OPEN' && origin === 'BOOKMARK') return existing;
  return {
    questionId,
    box: 1,
    dueDay: addDays(today, intervals[0]),
    status: 'OPEN',
    origin: existing?.origin ?? origin,
    createdDay: existing?.createdDay ?? today,
    lastReviewedDay: existing?.lastReviewedDay ?? null,
    lapses: existing ? existing.lapses + 1 : 0,
  };
}

export function isDue(item: RevisionItem, today: DayKey): boolean {
  return item.status === 'OPEN' && item.dueDay <= today;
}

/** Applies the result of a scheduled review. Reviews of items not yet due don't move boxes. */
export function review(
  item: RevisionItem,
  correct: boolean,
  today: DayKey,
  intervals: readonly number[] = DEFAULT_INTERVALS_DAYS,
): RevisionItem {
  if (!isDue(item, today)) return item;
  if (!correct) {
    return {
      ...item,
      box: 1,
      dueDay: addDays(today, intervals[0]),
      lastReviewedDay: today,
      lapses: item.lapses + 1,
    };
  }
  if (item.box >= intervals.length) {
    return { ...item, status: 'CLOSED', lastReviewedDay: today };
  }
  const nextBox = item.box + 1;
  return {
    ...item,
    box: nextBox,
    dueDay: addDays(today, intervals[nextBox - 1]),
    lastReviewedDay: today,
  };
}

/** Identifier of one due cycle, used to make "revision cleared" XP idempotent. */
export function cycleKey(item: RevisionItem): string {
  return `${item.questionId}:${item.box}:${item.dueDay}`;
}
