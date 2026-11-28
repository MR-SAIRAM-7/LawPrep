/**
 * The single source of truth for content shape.
 *
 * Used by: the bundled seed importer, the app's sync parser, the backend (server/) and the content
 * tooling in `tools/` (validate, build, upload). If content passes these schemas,
 * the app can display it.
 */
import { z } from 'zod';

import {
  isTopic,
  isTopicInSection,
  SECTIONS,
  TOPIC_ID_PATTERN,
  type SectionId,
  type TopicId,
} from './taxonomy';

export const LANGUAGES = ['en', 'te'] as const;
export type Language = (typeof LANGUAGES)[number];

/** How content is displayed: one language, or English and Telugu together like the real paper. */
export type ContentLanguage = Language | 'both';

/** The language to use where only one text fits (titles, list rows). */
export const primaryLanguage = (mode: ContentLanguage): Language => (mode === 'te' ? 'te' : 'en');

export const LocalizedTextSchema = z.object({
  en: z.string().trim().min(1, 'English text is required'),
  te: z.string().trim().min(1).optional(),
});
export type LocalizedText = z.infer<typeof LocalizedTextSchema>;

/**
 * Option keys are stored as letters (stable in data and history). They are *shown*
 * according to the exam profile: TG LAWCET numbers options 1–4.
 */
export const OPTION_KEYS = ['A', 'B', 'C', 'D', 'E'] as const;
export const OptionKeySchema = z.enum(OPTION_KEYS);
export type OptionKey = z.infer<typeof OptionKeySchema>;

export const OptionLabelStyleSchema = z.enum(['numeric', 'alpha']);
export type OptionLabelStyle = z.infer<typeof OptionLabelStyleSchema>;

/** Display label for an option key: `C` → `3` (numeric) or `C` (alpha). */
export function optionLabel(key: string, style: OptionLabelStyle): string {
  if (style === 'alpha') return key;
  const i = (OPTION_KEYS as readonly string[]).indexOf(key);
  return i >= 0 ? String(i + 1) : key;
}

/** Accepts an answer written as a letter (`C`) or as an official-key number (`3`). */
export function keyFromAnswer(value: string): string {
  const v = value.trim().toUpperCase();
  const n = Number(v);
  if (Number.isInteger(n) && n >= 1 && n <= OPTION_KEYS.length) return OPTION_KEYS[n - 1];
  return v;
}

export const OptionSchema = z.object({
  key: OptionKeySchema,
  text: LocalizedTextSchema,
});
export type Option = z.infer<typeof OptionSchema>;

/** A legal comprehension passage shared by several questions (Part C has 10 such questions). */
export const PassageSchema = z.object({
  id: z.string().regex(/^[A-Z0-9][A-Z0-9-]*$/, 'IDs use A-Z, 0-9 and dashes'),
  title: z.string().optional(),
  text: LocalizedTextSchema,
});
export type Passage = z.infer<typeof PassageSchema>;

/** A "matching items" question: List I is labelled a, b, c…; List II is labelled i, ii, iii…. */
export const MatchListsSchema = z
  .object({
    left: z.array(LocalizedTextSchema).min(2),
    right: z.array(LocalizedTextSchema).min(2),
  })
  .refine((m) => m.left.length <= 6 && m.right.length <= 6, { message: 'At most 6 items per list' });
export type MatchLists = z.infer<typeof MatchListsSchema>;

export const LIST_I_LABELS = ['a', 'b', 'c', 'd', 'e', 'f'] as const;
export const LIST_II_LABELS = ['i', 'ii', 'iii', 'iv', 'v', 'vi'] as const;

export const SectionSchema = z.enum(SECTIONS);
/** A topic tag. Which tags exist is data (the exam profile); see `configureTaxonomy`. */
export const TopicSchema = z
  .string()
  .regex(TOPIC_ID_PATTERN, 'Topic tags use A-Z, 0-9 and underscores')
  .refine((t) => isTopic(t), { message: 'Unknown topic tag (add it to the exam profile first)' });

/**
 * - `draft`: not ready; never built or uploaded.
 * - `reviewed`: checked by a person other than the author.
 * - `sample`: demo content shipped with the skeleton. It can be bundled but never uploaded.
 * - `ai_verified`: written by the backend's content generator and passed its automatic checks
 *   (schema, QA rules and an independent answer check). Shown with an "AI-generated" label
 *   until a person reviews it.
 */
export const REVIEW_STATUSES = ['draft', 'reviewed', 'sample', 'ai_verified'] as const;
export const ReviewStatusSchema = z.enum(REVIEW_STATUSES);
export type ReviewStatus = z.infer<typeof ReviewStatusSchema>;

export const DifficultySchema = z.enum(['easy', 'medium', 'hard']);
export type Difficulty = z.infer<typeof DifficultySchema>;

const isoDate = z
  .string()
  .refine((s) => !Number.isNaN(Date.parse(s)), { message: 'Expected an ISO date/time' });

export const QuestionSchema = z
  .object({
    id: z.string().regex(/^[A-Z0-9][A-Z0-9-]*$/, 'IDs use A-Z, 0-9 and dashes'),
    setId: z.string().min(1),
    position: z.number().int().positive(),
    section: SectionSchema,
    topic: TopicSchema,
    subtopic: z.string().optional(),
    difficulty: DifficultySchema.optional(),
    question: LocalizedTextSchema,
    /** Shared comprehension passage shown above the question. */
    passage: PassageSchema.optional(),
    /** List I / List II for matching-items questions. */
    match: MatchListsSchema.optional(),
    options: z.array(OptionSchema).min(2),
    correct: OptionKeySchema,
    explanation: LocalizedTextSchema.optional(),
    source: z.string().optional(),
    lawVersionNote: z.string().optional(),
    reviewStatus: ReviewStatusSchema,
    version: z.number().int().positive().default(1),
  })
  .superRefine((q, ctx) => {
    const keys = q.options.map((o) => o.key);
    if (new Set(keys).size !== keys.length) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'Option keys must be unique' });
    }
    if (!keys.includes(q.correct)) {
      ctx.addIssue({
        code: 'custom',
        path: ['correct'],
        message: `Correct key ${q.correct} is not one of the options`,
      });
    }
    if (!isTopicInSection(q.section, q.topic)) {
      ctx.addIssue({
        code: 'custom',
        path: ['topic'],
        message: `Topic ${q.topic} does not belong to section ${q.section}`,
      });
    }
  });
export type Question = z.infer<typeof QuestionSchema>;

export const SET_KINDS = [
  'pyq_paper',
  'mock',
  'topic_set',
  'current_affairs',
  'reasoning',
  'card_check',
] as const;
export const SetKindSchema = z.enum(SET_KINDS);
export type SetKind = z.infer<typeof SetKindSchema>;

export const SetStatusSchema = z.enum(['draft', 'published', 'retired']);
export type SetStatus = z.infer<typeof SetStatusSchema>;

export const QuestionSetSchema = z.object({
  id: z.string().regex(/^[A-Z0-9][A-Z0-9-]*$/),
  title: z.string().min(1),
  kind: SetKindSchema,
  section: SectionSchema.nullable().default(null),
  exam: z.string().optional(),
  year: z.number().int().optional(),
  level: z.enum(['5Y', '3Y']).optional(),
  shift: z.number().int().optional(),
  examProfileId: z.string().optional(),
  /** Overrides the exam profile duration (for mocks) or section pace (for tests). */
  durationMin: z.number().positive().optional(),
  releaseAt: isoDate,
  status: SetStatusSchema,
  version: z.number().int().positive().default(1),
  questions: z.array(QuestionSchema),
});
export type QuestionSet = z.infer<typeof QuestionSetSchema>;

export const SyllabusMappingSchema = z.object({
  /** Telangana Board of Intermediate Education. */
  board: z.enum(['TGBIE']),
  year: z.enum(['INTER_1', 'INTER_2']),
  subject: z.enum(['CIVICS', 'ECONOMICS', 'COMMERCE', 'OTHER']),
  textbookEdition: z.string().min(1),
  chapter: z.string().min(1),
});
export type SyllabusMapping = z.infer<typeof SyllabusMappingSchema>;

export const ReferenceSchema = z.object({
  label: z.string().min(1),
  detail: z.string().optional(),
});

export const ConceptCardSchema = z
  .object({
    id: z.string().regex(/^[A-Z0-9][A-Z0-9-]*$/),
    section: SectionSchema,
    topic: TopicSchema,
    subtopic: z.string().optional(),
    title: LocalizedTextSchema,
    explanation: LocalizedTextSchema,
    example: LocalizedTextSchema.optional(),
    /** Important Articles, sections, maxims, cases or definitions. */
    keyReferences: z.array(ReferenceSchema).default([]),
    remember: LocalizedTextSchema,
    trap: LocalizedTextSchema.optional(),
    /** Questions that practise this concept. */
    questionIds: z.array(z.string()).default([]),
    /** One or two quick-check questions shown on the card. */
    quickCheckIds: z.array(z.string()).max(3).default([]),
    syllabus: z.array(SyllabusMappingSchema).default([]),
    sources: z.array(z.string()).min(1, 'Cite at least one source'),
    lawVersionDate: z.string().optional(),
    reviewStatus: ReviewStatusSchema,
    version: z.number().int().positive().default(1),
  })
  .superRefine((c, ctx) => {
    if (!isTopicInSection(c.section, c.topic)) {
      ctx.addIssue({
        code: 'custom',
        path: ['topic'],
        message: `Topic ${c.topic} does not belong to section ${c.section}`,
      });
    }
  });
export type ConceptCard = z.infer<typeof ConceptCardSchema>;

/** One part of a study note: a heading, a paragraph and optional bullet points. */
export const MaterialSectionSchema = z.object({
  heading: LocalizedTextSchema,
  body: LocalizedTextSchema,
  bullets: z.array(LocalizedTextSchema).default([]),
});
export type MaterialSection = z.infer<typeof MaterialSectionSchema>;

/**
 * Study material: a longer, structured note on a topic (a few minutes of reading),
 * linked to the concept cards and questions that go with it.
 */
export const StudyMaterialSchema = z
  .object({
    id: z.string().regex(/^[A-Z0-9][A-Z0-9-]*$/, 'IDs use A-Z, 0-9 and dashes'),
    section: SectionSchema,
    topic: TopicSchema,
    subtopic: z.string().optional(),
    title: LocalizedTextSchema,
    summary: LocalizedTextSchema,
    sections: z.array(MaterialSectionSchema).min(1).max(12),
    keyPoints: z.array(LocalizedTextSchema).default([]),
    keyReferences: z.array(ReferenceSchema).default([]),
    /** Concept cards that cover the same ground. */
    cardIds: z.array(z.string()).default([]),
    /** Questions to practise after reading. */
    questionIds: z.array(z.string()).default([]),
    readMinutes: z.number().int().positive().max(60).optional(),
    sources: z.array(z.string()).min(1, 'Cite at least one source'),
    lawVersionDate: z.string().optional(),
    reviewStatus: ReviewStatusSchema,
    version: z.number().int().positive().default(1),
  })
  .superRefine((m, ctx) => {
    if (!isTopicInSection(m.section, m.topic)) {
      ctx.addIssue({
        code: 'custom',
        path: ['topic'],
        message: `Topic ${m.topic} does not belong to section ${m.section}`,
      });
    }
  });
export type StudyMaterial = z.infer<typeof StudyMaterialSchema>;

export const ExamProfileSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    state: z.literal('TG'),
    level: z.enum(['5Y', '3Y']),
    durationMin: z.number().positive(),
    optionsPerQuestion: z.number().int().min(2).max(5),
    /** How options are labelled in the real exam (TG: "numbered as 1, 2, 3 and 4"). */
    optionLabels: OptionLabelStyleSchema.default('numeric'),
    negativeMarkPerWrong: z.number().min(0),
    /**
     * The paper pattern and topic list. `passageQuestions` = how many of the part's questions
     * are based on comprehension passages. `topics` (optional) replaces the built-in topic list
     * of the part: `weight` is the expected number of questions per paper, used to balance
     * generated content until previous-year papers give the real mix.
     */
    sections: z.array(
      z.object({
        id: SectionSchema,
        questionCount: z.number().int().positive(),
        passageQuestions: z.number().int().min(0).default(0),
        topics: z
          .array(
            z.object({
              id: z.string().regex(TOPIC_ID_PATTERN, 'Topic tags use A-Z, 0-9 and underscores'),
              label: z.string().trim().min(1),
              weight: z.number().min(0).default(1),
            }),
          )
          .default([]),
      }),
    ),
    languages: z.array(z.string()).min(1),
    officialUrl: z.string().optional(),
    notes: z.string().optional(),
    version: z.number().int().positive().default(1),
  })
  .transform((p) => ({
    ...p,
    totalQuestions: p.sections.reduce((sum, s) => sum + s.questionCount, 0),
  }));
export type ExamProfile = z.infer<typeof ExamProfileSchema>;

export const SeedBundleSchema = z.object({
  seedVersion: z.number().int().positive(),
  /** Hash of the bundled content; the build bumps `seedVersion` only when it changes. */
  contentHash: z.string().optional(),
  generatedAt: isoDate,
  examProfiles: z.array(ExamProfileSchema),
  sets: z.array(QuestionSetSchema),
  cards: z.array(ConceptCardSchema),
  materials: z.array(StudyMaterialSchema).default([]),
});
export type SeedBundle = z.infer<typeof SeedBundleSchema>;

/** Picks the text in the requested language, falling back to English. */
export function localized(text: LocalizedText | null | undefined, lang: Language): string {
  if (!text) return '';
  return (lang === 'te' && text.te) || text.en;
}

export function hasLanguage(text: LocalizedText | null | undefined, lang: Language): boolean {
  if (!text) return false;
  return lang === 'en' ? Boolean(text.en) : Boolean(text.te);
}

export type { SectionId, TopicId };
