import type { SectionId, TopicId } from '../content/taxonomy';

export const ATTEMPT_MODES = ['PRACTICE', 'SECTION', 'MOCK', 'CHALLENGE', 'REVISION'] as const;
export type AttemptMode = (typeof ATTEMPT_MODES)[number];

export type AttemptStatus = 'IN_PROGRESS' | 'SUBMITTED';

export const CONFIDENCE_LEVELS = ['SURE', 'UNSURE', 'GUESS'] as const;
export type Confidence = (typeof CONFIDENCE_LEVELS)[number];

export const ERROR_TAGS = ['DIDNT_KNOW', 'CARELESS', 'TIME', 'GUESSED'] as const;
export type ErrorTag = (typeof ERROR_TAGS)[number];

export const ERROR_TAG_LABELS: Record<ErrorTag, string> = {
  DIDNT_KNOW: "Didn't know",
  CARELESS: 'Careless',
  TIME: 'Ran out of time',
  GUESSED: 'Guessed',
};

export const CONFIDENCE_LABELS: Record<Confidence, string> = {
  SURE: 'Sure',
  UNSURE: 'Unsure',
  GUESS: 'Guess',
};

/** The minimum a scoring function needs to know about a question. */
export interface ScorableQuestion {
  id: string;
  section: SectionId;
  topic: TopicId;
  correctKey: string;
}

/** The minimum a scoring function needs to know about a response. */
export interface ScorableResponse {
  questionId: string;
  selectedKey: string | null;
  timeSpentMs: number;
}

/** Per-question state while a test is running. */
export interface ResponseState extends ScorableResponse {
  visited: boolean;
  flagged: boolean;
  confidence: Confidence | null;
}

/** Feedback behaviour for each mode. */
export const MODE_BEHAVIOUR: Record<
  AttemptMode,
  { instantFeedback: boolean; timed: boolean; askConfidence: boolean }
> = {
  PRACTICE: { instantFeedback: true, timed: false, askConfidence: true },
  REVISION: { instantFeedback: true, timed: false, askConfidence: true },
  CHALLENGE: { instantFeedback: false, timed: false, askConfidence: true },
  SECTION: { instantFeedback: false, timed: true, askConfidence: false },
  MOCK: { instantFeedback: false, timed: true, askConfidence: false },
};
