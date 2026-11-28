/**
 * Postgres schema (Drizzle). After changing this file run `npm run db:generate` to add a
 * migration in server/drizzle. Migrations run automatically on startup.
 *
 * Content rows are never deleted once published: they are retired, so old attempts on
 * phones still resolve. A content change bumps the parent set's (or card's) `version`,
 * which makes phones download it again on their next sync.
 */
import { sql } from 'drizzle-orm';
import {
  bigserial,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import type {
  ConceptCard,
  ExamProfile,
  LocalizedText,
  MatchLists,
  Option,
  Passage,
  StudyMaterial,
} from '../content/shared';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const createdAt = () => ts('created_at').notNull().defaultNow();
const updatedAt = () =>
  ts('updated_at')
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/** `authored` = imported from the content repo; `ai` = written by the generator. */
export type ContentOrigin = 'authored' | 'ai';
export type PublishStatus = 'draft' | 'published' | 'retired';

// ───────────────────────────── Content ─────────────────────────────

export const examProfiles = pgTable('exam_profiles', {
  id: text('id').primaryKey(),
  version: integer('version').notNull().default(1),
  contentHash: text('content_hash'),
  data: jsonb('data').$type<ExamProfile>().notNull(),
  updatedAt: updatedAt(),
});

export const questionSets = pgTable(
  'question_sets',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    kind: text('kind').notNull(),
    section: text('section'),
    exam: text('exam'),
    year: integer('year'),
    level: text('level'),
    shift: integer('shift'),
    examProfileId: text('exam_profile_id'),
    durationMin: integer('duration_min'),
    questionCount: integer('question_count').notNull(),
    version: integer('version').notNull().default(1),
    contentHash: text('content_hash'),
    status: text('status').$type<PublishStatus>().notNull().default('draft'),
    releaseAt: ts('release_at').notNull().defaultNow(),
    origin: text('origin').$type<ContentOrigin>().notNull().default('authored'),
    /** Idempotency key for generated content, e.g. `2026-11-28:set:0`. */
    generationSlot: text('generation_slot'),
    generationRunId: uuid('generation_run_id'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('question_sets_visible_idx').on(t.status, t.releaseAt),
    uniqueIndex('question_sets_slot_idx').on(t.generationSlot),
  ],
);

export const questions = pgTable(
  'questions',
  {
    id: text('id').primaryKey(),
    setId: text('set_id')
      .notNull()
      .references(() => questionSets.id),
    position: integer('position').notNull(),
    section: text('section').notNull(),
    topic: text('topic').notNull(),
    subtopic: text('subtopic'),
    difficulty: text('difficulty'),
    question: jsonb('question').$type<LocalizedText>().notNull(),
    passage: jsonb('passage').$type<Passage>(),
    match: jsonb('match').$type<MatchLists>(),
    options: jsonb('options').$type<Option[]>().notNull(),
    correctKey: text('correct_key').notNull(),
    explanation: jsonb('explanation').$type<LocalizedText>(),
    source: text('source'),
    lawVersionNote: text('law_version_note'),
    reviewStatus: text('review_status').notNull(),
    version: integer('version').notNull().default(1),
    /** Normalised hash of the stem, to reject duplicates. */
    stemHash: text('stem_hash').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('questions_set_idx').on(t.setId, t.position),
    index('questions_topic_idx').on(t.section, t.topic),
    index('questions_stem_idx').on(t.stemHash),
  ],
);

export const conceptCards = pgTable(
  'concept_cards',
  {
    id: text('id').primaryKey(),
    section: text('section').notNull(),
    topic: text('topic').notNull(),
    titleHash: text('title_hash').notNull(),
    version: integer('version').notNull().default(1),
    contentHash: text('content_hash'),
    status: text('status').$type<PublishStatus>().notNull().default('published'),
    origin: text('origin').$type<ContentOrigin>().notNull().default('authored'),
    data: jsonb('data').$type<ConceptCard>().notNull(),
    generationSlot: text('generation_slot'),
    generationRunId: uuid('generation_run_id'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('concept_cards_topic_idx').on(t.topic, t.status),
    uniqueIndex('concept_cards_slot_idx').on(t.generationSlot),
  ],
);

export const studyMaterials = pgTable(
  'study_materials',
  {
    id: text('id').primaryKey(),
    section: text('section').notNull(),
    topic: text('topic').notNull(),
    titleHash: text('title_hash').notNull(),
    version: integer('version').notNull().default(1),
    contentHash: text('content_hash'),
    status: text('status').$type<PublishStatus>().notNull().default('published'),
    origin: text('origin').$type<ContentOrigin>().notNull().default('authored'),
    data: jsonb('data').$type<StudyMaterial>().notNull(),
    generationSlot: text('generation_slot'),
    generationRunId: uuid('generation_run_id'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('study_materials_topic_idx').on(t.topic, t.status),
    uniqueIndex('study_materials_slot_idx').on(t.generationSlot),
  ],
);

export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  body: text('body'),
  link: text('link'),
  publishAt: ts('publish_at').notNull().defaultNow(),
  expiresAt: ts('expires_at'),
  createdAt: createdAt(),
});

// ───────────────────────────── Feedback and devices ─────────────────────────────

export const REPORT_REASONS = ['wrong_answer', 'typo', 'unclear', 'outdated', 'telugu', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const contentReports = pgTable(
  'content_reports',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    questionId: text('question_id').notNull(),
    reason: text('reason').$type<ReportReason>().notNull(),
    note: text('note'),
    appVersion: text('app_version'),
    status: text('status').$type<'open' | 'resolved' | 'dismissed'>().notNull().default('open'),
    createdAt: createdAt(),
    resolvedAt: ts('resolved_at'),
  },
  (t) => [index('content_reports_status_idx').on(t.status, t.createdAt)],
);

/** Expo push tokens. No personal data: a token identifies an app install, not a person. */
export const devices = pgTable('devices', {
  token: text('token').primaryKey(),
  platform: text('platform').notNull(),
  appVersion: text('app_version'),
  enabled: integer('enabled').notNull().default(1),
  createdAt: createdAt(),
  lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
});

// ───────────────────────────── Generation ─────────────────────────────

export interface RunLogEntry {
  at: string;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface RunStats {
  sets: number;
  questions: number;
  cards: number;
  materials: number;
  rejected: number;
  skipped: number;
  inputTokens: number;
  outputTokens: number;
  published: string[];
  drafts: string[];
  /** Full model papers written in this run. */
  papers: number;
  /** Calls and tokens per `provider:model`. */
  models?: Record<string, { calls: number; inputTokens: number; outputTokens: number }>;
}

export const generationRuns = pgTable(
  'generation_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** `daily:2026-11-28`, `custom:…` */
    planKey: text('plan_key').notNull(),
    trigger: text('trigger').notNull(),
    plan: jsonb('plan').notNull(),
    status: text('status').$type<'running' | 'succeeded' | 'partial' | 'failed' | 'skipped'>().notNull(),
    startedAt: createdAt(),
    finishedAt: ts('finished_at'),
    stats: jsonb('stats').$type<RunStats>(),
    error: text('error'),
    log: jsonb('log')
      .$type<RunLogEntry[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
  },
  (t) => [
    index('generation_runs_started_idx').on(t.startedAt),
    index('generation_runs_plan_idx').on(t.planKey),
  ],
);

/** Recent news headlines, used as the only factual basis for current-affairs questions. */
export const newsItems = pgTable(
  'news_items',
  {
    id: text('id').primaryKey(),
    url: text('url').notNull(),
    title: text('title').notNull(),
    summary: text('summary'),
    source: text('source').notNull(),
    publishedAt: ts('published_at'),
    fetchedAt: ts('fetched_at').notNull().defaultNow(),
    usedAt: ts('used_at'),
  },
  (t) => [index('news_items_published_idx').on(t.publishedAt)],
);

/** Runtime settings edited on the admin page (see src/settings.ts). */
export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: updatedAt(),
});
