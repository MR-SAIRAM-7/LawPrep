import type { SectionId, TopicId } from '../content/taxonomy';
import type { AttemptMode, Confidence, ErrorTag } from '../exam/types';
import type { DayKey } from '@/lib/day';

/**
 * One answered (or skipped) question in one attempt, flattened for analytics.
 * Built by the analytics repository from `responses` joined with `questions` and `attempts`.
 */
export interface ResponseFact {
  attemptId: string;
  attemptMode: AttemptMode;
  /** Day the attempt started; used to count distinct sessions. */
  sessionDay: DayKey;
  questionId: string;
  section: SectionId;
  topic: TopicId;
  selectedKey: string | null;
  /** The current answer key (never the stored one). */
  correctKey: string;
  timeSpentMs: number;
  /** First recorded response to this question across all modes. */
  firstExposure: boolean;
  answeredAt: number | null;
  errorTag: ErrorTag | null;
  confidence: Confidence | null;
}

export type FactScope = 'FIRST' | 'ALL';

export function inScope(facts: readonly ResponseFact[], scope: FactScope): ResponseFact[] {
  return scope === 'ALL' ? [...facts] : facts.filter((f) => f.firstExposure);
}

export const isAnswered = (f: ResponseFact) => f.selectedKey != null;
export const isRight = (f: ResponseFact) => f.selectedKey != null && f.selectedKey === f.correctKey;
export const isWrong = (f: ResponseFact) => f.selectedKey != null && f.selectedKey !== f.correctKey;
