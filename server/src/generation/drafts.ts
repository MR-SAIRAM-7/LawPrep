/**
 * Shapes the model writes. These are deliberately simpler than the app's content schema
 * (no ids, options as a plain list numbered 1–4, nullable instead of optional fields) so
 * structured outputs can describe them. `assemble.ts` turns drafts into real content and
 * validates the result against the shared schema.
 */
import { z } from 'zod';

const nonEmpty = z.string().trim().min(1);

export const DraftTextSchema = z.object({
  en: nonEmpty,
  /** Telugu, or null when not written. */
  te: z.string().nullable(),
});
export type DraftText = z.infer<typeof DraftTextSchema>;

export const DraftQuestionSchema = z.object({
  topic: nonEmpty,
  subtopic: z.string().nullable(),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  /** For passage-based questions: the `ref` of a passage in `passages`. */
  passageRef: z.string().nullable(),
  question: DraftTextSchema,
  /** Matching-items questions only: List I and List II (2–6 items each). */
  listI: z.array(DraftTextSchema).nullable(),
  listII: z.array(DraftTextSchema).nullable(),
  /** Exactly four options, in the order they are numbered 1–4. */
  options: z.array(DraftTextSchema).length(4),
  correctOption: z.enum(['1', '2', '3', '4']),
  explanation: DraftTextSchema,
  lawVersionNote: z.string().nullable(),
  /** Current affairs: the id of the news item the question is based on. */
  newsRef: z.string().nullable(),
});
export type DraftQuestion = z.infer<typeof DraftQuestionSchema>;

export const DraftPassageSchema = z.object({
  ref: nonEmpty,
  title: z.string().nullable(),
  text: DraftTextSchema,
});

export const DraftQuestionBatchSchema = z.object({
  passages: z.array(DraftPassageSchema),
  questions: z.array(DraftQuestionSchema).min(1),
});
export type DraftQuestionBatch = z.infer<typeof DraftQuestionBatchSchema>;

export const VERIFY_ISSUES = [
  'factually_wrong',
  'multiple_correct',
  'no_correct_option',
  'ambiguous',
  'outdated_law',
  'not_supported_by_source',
  'explanation_wrong',
  'poor_telugu',
  'too_trivial',
] as const;
export type VerifyIssue = (typeof VERIFY_ISSUES)[number];

/** Issues that only lower quality; anything else rejects the question. */
export const SOFT_ISSUES: readonly VerifyIssue[] = ['poor_telugu', 'too_trivial'];

export const VerificationSchema = z.object({
  results: z.array(
    z.object({
      index: z.number().int(),
      /** The option the checker believes is correct, or `none`. */
      answer: z.enum(['1', '2', '3', '4', 'none']),
      confidence: z.enum(['high', 'medium', 'low']),
      issues: z.array(z.enum(VERIFY_ISSUES)),
      comment: z.string().nullable(),
    }),
  ),
});
export type Verification = z.infer<typeof VerificationSchema>;

export const DraftReferenceSchema = z.object({ label: nonEmpty, detail: z.string().nullable() });

export const DraftCardSchema = z.object({
  subtopic: z.string().nullable(),
  title: DraftTextSchema,
  explanation: DraftTextSchema,
  example: DraftTextSchema.nullable(),
  keyReferences: z.array(DraftReferenceSchema),
  remember: DraftTextSchema,
  trap: DraftTextSchema.nullable(),
  sources: z.array(nonEmpty).min(1),
  lawVersionDate: z.string().nullable(),
  /** Two quick-check questions on exactly this concept. */
  quickChecks: z.array(DraftQuestionSchema).min(1).max(3),
});
export type DraftCard = z.infer<typeof DraftCardSchema>;

export const DraftMaterialSchema = z.object({
  subtopic: z.string().nullable(),
  title: DraftTextSchema,
  summary: DraftTextSchema,
  sections: z
    .array(
      z.object({
        heading: DraftTextSchema,
        body: DraftTextSchema,
        bullets: z.array(DraftTextSchema),
      }),
    )
    .min(2)
    .max(10),
  keyPoints: z.array(DraftTextSchema),
  keyReferences: z.array(DraftReferenceSchema),
  sources: z.array(nonEmpty).min(1),
  lawVersionDate: z.string().nullable(),
  readMinutes: z.number().int(),
});
export type DraftMaterial = z.infer<typeof DraftMaterialSchema>;

/** Explanations for previous-year questions, written against the official key. */
export const ExplanationBatchSchema = z.object({
  results: z.array(
    z.object({
      index: z.number().int(),
      /** False when the official answer looks wrong to the writer: flag it instead of explaining. */
      agreesWithKey: z.boolean(),
      explanation: DraftTextSchema,
      lawVersionNote: z.string().nullable(),
    }),
  ),
});
export type ExplanationBatch = z.infer<typeof ExplanationBatchSchema>;

export const DocReviewSchema = z.object({
  approve: z.boolean(),
  issues: z.array(z.string()),
  comment: z.string().nullable(),
});
export type DocReview = z.infer<typeof DocReviewSchema>;
