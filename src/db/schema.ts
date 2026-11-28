/**
 * Local SQLite schema (Drizzle). After changing this file run `npm run db:generate`
 * to create a migration in `src/db/migrations`. Never edit a generated migration
 * that has shipped in a build.
 *
 * Content tables are replaced by seed import and sync. History tables (attempts,
 * responses, meta, revision, progress, XP) are never touched by sync.
 */
import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import type {
  ConceptCard,
  ExamProfile,
  LocalizedText,
  MatchLists,
  Option,
  Passage,
  StudyMaterial,
} from '@/domain/content/schema';

// ───────────────────────────── Content (synced) ─────────────────────────────

export const examProfiles = sqliteTable('exam_profiles', {
  id: text('id').primaryKey(),
  data: text('data', { mode: 'json' }).$type<ExamProfile>().notNull(),
  version: integer('version').notNull(),
});

export const questionSets = sqliteTable(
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
    version: integer('version').notNull(),
    status: text('status').notNull(),
    releaseAt: integer('release_at').notNull(),
    isSample: integer('is_sample', { mode: 'boolean' }).notNull().default(false),
    /** Written by the backend's content generator (shown with an "AI-generated" label). */
    isAi: integer('is_ai', { mode: 'boolean' }).notNull().default(false),
    syncedAt: integer('synced_at').notNull(),
  },
  (t) => [index('question_sets_kind_idx').on(t.kind, t.status)],
);

export const questions = sqliteTable(
  'questions',
  {
    id: text('id').primaryKey(),
    setId: text('set_id').notNull(),
    position: integer('position').notNull(),
    section: text('section').notNull(),
    topic: text('topic').notNull(),
    subtopic: text('subtopic'),
    difficulty: text('difficulty'),
    question: text('question', { mode: 'json' }).$type<LocalizedText>().notNull(),
    options: text('options', { mode: 'json' }).$type<Option[]>().notNull(),
    correctKey: text('correct_key').notNull(),
    explanation: text('explanation', { mode: 'json' }).$type<LocalizedText>(),
    source: text('source'),
    lawVersionNote: text('law_version_note'),
    reviewStatus: text('review_status').notNull(),
    version: integer('version').notNull(),
    /** Shared comprehension passage (stored with each question that uses it). */
    passage: text('passage', { mode: 'json' }).$type<Passage>(),
    /** List I / List II for matching-items questions. */
    match: text('match', { mode: 'json' }).$type<MatchLists>(),
  },
  (t) => [
    index('questions_set_idx').on(t.setId, t.position),
    index('questions_topic_idx').on(t.section, t.topic),
  ],
);

export const conceptCards = sqliteTable(
  'concept_cards',
  {
    id: text('id').primaryKey(),
    section: text('section').notNull(),
    topic: text('topic').notNull(),
    titleEn: text('title_en').notNull(),
    data: text('data', { mode: 'json' }).$type<ConceptCard>().notNull(),
    reviewStatus: text('review_status').notNull(),
    status: text('status').notNull().default('published'),
    version: integer('version').notNull(),
  },
  (t) => [index('concept_cards_topic_idx').on(t.topic)],
);

/** Longer study notes per topic (synced like cards). */
export const studyMaterials = sqliteTable(
  'study_materials',
  {
    id: text('id').primaryKey(),
    section: text('section').notNull(),
    topic: text('topic').notNull(),
    titleEn: text('title_en').notNull(),
    data: text('data', { mode: 'json' }).$type<StudyMaterial>().notNull(),
    reviewStatus: text('review_status').notNull(),
    status: text('status').notNull().default('published'),
    version: integer('version').notNull(),
  },
  (t) => [index('study_materials_topic_idx').on(t.topic)],
);

export const cardQuestionLinks = sqliteTable(
  'card_question_links',
  {
    cardId: text('card_id').notNull(),
    questionId: text('question_id').notNull(),
    /** PRACTICE | QUICK_CHECK */
    role: text('role').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.cardId, t.questionId, t.role] }),
    index('card_links_question_idx').on(t.questionId),
  ],
);

export const announcements = sqliteTable('announcements', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  body: text('body'),
  link: text('link'),
  publishAt: integer('publish_at').notNull(),
  expiresAt: integer('expires_at'),
});

/** Small key/value table for values that must change atomically with content (seed version). */
export const appMeta = sqliteTable('app_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

// ───────────────────────────── History (never synced over) ─────────────────────────────

export const attempts = sqliteTable(
  'attempts',
  {
    id: text('id').primaryKey(),
    setId: text('set_id'),
    mode: text('mode').notNull(),
    title: text('title').notNull(),
    questionIds: text('question_ids', { mode: 'json' }).$type<string[]>().notNull(),
    examProfileId: text('exam_profile_id'),
    startedAt: integer('started_at').notNull(),
    deadlineAt: integer('deadline_at'),
    durationMs: integer('duration_ms'),
    finishedAt: integer('finished_at'),
    status: text('status').notNull(),
    isFirstAttempt: integer('is_first_attempt', { mode: 'boolean' }).notNull(),
    currentIndex: integer('current_index').notNull().default(0),
  },
  (t) => [index('attempts_status_idx').on(t.status), index('attempts_set_idx').on(t.setId)],
);

export const responses = sqliteTable(
  'responses',
  {
    attemptId: text('attempt_id').notNull(),
    questionId: text('question_id').notNull(),
    position: integer('position').notNull(),
    selectedKey: text('selected_key'),
    /** The answer key when she answered; differs from the current key after a correction. */
    keyAtAnswer: text('key_at_answer'),
    confidence: text('confidence'),
    timeSpentMs: integer('time_spent_ms').notNull().default(0),
    flagged: integer('flagged', { mode: 'boolean' }).notNull().default(false),
    visited: integer('visited', { mode: 'boolean' }).notNull().default(false),
    errorTag: text('error_tag'),
    /** First time an option was selected. */
    answeredAt: integer('answered_at'),
    updatedAt: integer('updated_at').notNull(),
    /** Set on submit: first recorded exposure to this question across all modes. */
    firstExposure: integer('first_exposure', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.attemptId, t.questionId] }),
    index('responses_question_idx').on(t.questionId),
  ],
);

export const questionMeta = sqliteTable('question_meta', {
  questionId: text('question_id').primaryKey(),
  bookmarked: integer('bookmarked', { mode: 'boolean' }).notNull().default(false),
  note: text('note'),
  updatedAt: integer('updated_at').notNull(),
});

export const revisionItems = sqliteTable(
  'revision_items',
  {
    questionId: text('question_id').primaryKey(),
    box: integer('box').notNull(),
    dueDay: text('due_day').notNull(),
    status: text('status').notNull(),
    origin: text('origin').notNull(),
    createdDay: text('created_day').notNull(),
    lastReviewedDay: text('last_reviewed_day'),
    lapses: integer('lapses').notNull().default(0),
  },
  (t) => [index('revision_due_idx').on(t.status, t.dueDay)],
);

export const cardProgress = sqliteTable('card_progress', {
  cardId: text('card_id').primaryKey(),
  /** NEW | READ | CHECKED */
  status: text('status').notNull(),
  /** Diagnostic result: STUDIED | NEEDS_REVISION | NEW */
  familiarity: text('familiarity'),
  readAt: integer('read_at'),
  checkedAt: integer('checked_at'),
  updatedAt: integer('updated_at').notNull(),
});

// ───────────────────────────── Gamification (Phase 2) ─────────────────────────────

export const xpEvents = sqliteTable(
  'xp_events',
  {
    key: text('key').primaryKey(),
    amount: integer('amount').notNull(),
    baseAmount: integer('base_amount').notNull(),
    category: text('category').notNull(),
    day: text('day').notNull(),
    at: integer('at').notNull(),
    ruleVersion: integer('rule_version').notNull(),
    reason: text('reason').notNull(),
  },
  (t) => [index('xp_day_idx').on(t.day)],
);

export const dailyActivity = sqliteTable('daily_activity', {
  day: text('day').primaryKey(),
  practiceAnswered: integer('practice_answered').notNull().default(0),
  revisionDone: integer('revision_done').notNull().default(0),
  challengeDone: integer('challenge_done', { mode: 'boolean' }).notNull().default(false),
  meaningful: integer('meaningful', { mode: 'boolean' }).notNull().default(false),
  updatedAt: integer('updated_at').notNull(),
});

export const badgeAwards = sqliteTable('badge_awards', {
  key: text('key').primaryKey(),
  badgeId: text('badge_id').notNull(),
  awardedAt: integer('awarded_at').notNull(),
  ruleVersion: integer('rule_version').notNull(),
  evidence: text('evidence', { mode: 'json' }).$type<Record<string, number | string>>().notNull(),
});

export const dailyChallenges = sqliteTable('daily_challenges', {
  day: text('day').primaryKey(),
  questionIds: text('question_ids', { mode: 'json' }).$type<string[]>().notNull(),
  attemptId: text('attempt_id'),
  completedAt: integer('completed_at'),
});
