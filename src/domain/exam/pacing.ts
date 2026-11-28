/**
 * Pacing checkpoints for timed tests: how many questions had been answered at
 * each checkpoint, compared with an even pace through the paper.
 */
import { MINUTE_MS } from './timer';

export interface PacingInput {
  startedAt: number;
  durationMs: number;
  totalQuestions: number;
  /** Timestamp of the first answer to each answered question. */
  firstAnsweredAt: readonly number[];
  checkpointsMin?: readonly number[];
}

export interface PacingCheckpoint {
  minute: number;
  answered: number;
  target: number;
  /** answered - target: negative means behind an even pace */
  delta: number;
}

export function pacingCheckpoints({
  startedAt,
  durationMs,
  totalQuestions,
  firstAnsweredAt,
  checkpointsMin = [30, 60],
}: PacingInput): PacingCheckpoint[] {
  return checkpointsMin
    .filter((m) => m * MINUTE_MS < durationMs)
    .map((minute) => {
      const cutoff = startedAt + minute * MINUTE_MS;
      const answered = firstAnsweredAt.filter((t) => t <= cutoff).length;
      const target = Math.round((totalQuestions * minute * MINUTE_MS) / durationMs);
      return { minute, answered, target, delta: answered - target };
    });
}
