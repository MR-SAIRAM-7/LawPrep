/** Calendar helpers in a fixed time zone (the learner's: Asia/Kolkata by default). */

export type DayKey = string; // YYYY-MM-DD

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

function parts(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  });
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, weekday: p.weekday.toUpperCase().slice(0, 3) as Weekday };
}

export const dayKey = (date: Date, timeZone: string): DayKey => parts(date, timeZone).day;
export const weekdayOf = (date: Date, timeZone: string): Weekday => parts(date, timeZone).weekday;

/** True for an IANA time zone this runtime knows (e.g. `Asia/Kolkata`). */
export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function isDayKey(value: string): value is DayKey {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

/** Weekday of a day key (calendar date, independent of time zone). */
export const weekdayOfKey = (day: DayKey): Weekday => WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];

/** Days since 1970-01-01 for a day key; used for deterministic rotations. */
export const dayNumber = (day: DayKey) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

/** `2026-11-28` → `261128` (compact part of generated ids). */
export const compactDay = (day: DayKey) => day.slice(2).replaceAll('-', '');

/** `2026-11-28` → `28 Nov 2026` */
export function displayDay(day: DayKey): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
