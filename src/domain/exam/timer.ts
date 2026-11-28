/**
 * Timer maths. The deadline is stored; remaining time is derived from the clock.
 * Rotation, backgrounding or process death therefore cannot drift the timer, and
 * a clock moved backwards can never grant more than the full duration.
 */

export const MINUTE_MS = 60_000;

export interface TimerInput {
  deadlineAt: number;
  durationMs: number;
  now: number;
}

export function remainingMs({ deadlineAt, durationMs, now }: TimerInput): number {
  return Math.min(durationMs, Math.max(0, deadlineAt - now));
}

export function isExpired(input: TimerInput): boolean {
  return remainingMs(input) === 0;
}

export function deadlineFor(startedAt: number, durationMs: number): number {
  return startedAt + durationMs;
}

/** Section tests get a proportional time limit. */
export function sectionTestDurationMs(questionCount: number, secondsPerQuestion: number): number {
  return Math.round(questionCount * secondsPerQuestion * 1000);
}

/** `MM:SS`, or `H:MM:SS` from one hour up. */
export function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Human duration such as `1h 12m` or `45s`. */
export function formatDuration(ms: number): string {
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const h = Math.floor(totalSec / 3600);
  const m = Math.round((totalSec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
