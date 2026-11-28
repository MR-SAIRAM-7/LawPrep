/**
 * Calendar-day helpers.
 *
 * A `DayKey` is a local calendar date formatted as `YYYY-MM-DD`. Streaks, revision
 * due dates and daily targets are all day-based, so they use DayKeys rather than
 * timestamps. Arithmetic is done in UTC on the parsed date so daylight-saving
 * shifts can never skip or repeat a day.
 */

export type DayKey = string;

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day of a timestamp or Date. */
export function toDayKey(input: number | Date = Date.now()): DayKey {
  const d = typeof input === 'number' ? new Date(input) : input;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isDayKey(value: string): value is DayKey {
  return DAY_KEY_PATTERN.test(value);
}

function parseUtc(day: DayKey): number {
  if (!isDayKey(day)) throw new Error(`Invalid day key: ${day}`);
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function formatUtc(ms: number): DayKey {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(day: DayKey, days: number): DayKey {
  return formatUtc(parseUtc(day) + days * DAY_MS);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function diffDays(from: DayKey, to: DayKey): number {
  return Math.round((parseUtc(to) - parseUtc(from)) / DAY_MS);
}

/** Inclusive list of days from `start` to `end`. Empty when end < start. */
export function dayRange(start: DayKey, end: DayKey): DayKey[] {
  const out: DayKey[] = [];
  const n = diffDays(start, end);
  for (let i = 0; i <= n; i++) out.push(addDays(start, i));
  return out;
}

export interface DayRange {
  start: DayKey;
  end: DayKey;
}

export function isWithin(day: DayKey, range: DayRange): boolean {
  return day >= range.start && day <= range.end;
}
