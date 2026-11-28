/**
 * Row ↔ domain mapping for content. Kept in one place so the rest of the app
 * works with domain-shaped objects, not raw rows.
 */
import type { InferSelectModel } from 'drizzle-orm';

import type {
  ConceptCard,
  MatchLists,
  Passage,
  Question,
  QuestionSet,
  SetKind,
  StudyMaterial,
} from '@/domain/content/schema';
import type { SectionId, TopicId } from '@/domain/content/taxonomy';

import type { questions, questionSets } from './schema';

export type QuestionRow = InferSelectModel<typeof questions>;
export type QuestionSetRow = InferSelectModel<typeof questionSets>;

/** A question as the UI uses it. */
export interface QuestionView {
  id: string;
  setId: string;
  position: number;
  section: SectionId;
  topic: TopicId;
  difficulty: string | null;
  question: Question['question'];
  passage: Passage | null;
  match: MatchLists | null;
  options: Question['options'];
  correctKey: string;
  explanation: Question['explanation'] | null;
  source: string | null;
  lawVersionNote: string | null;
  isSample: boolean;
  /** Written by the content generator and checked automatically, not yet by a person. */
  isAi: boolean;
  /** From a previous-year TG LAWCET paper. */
  isPyq: boolean;
}

export interface QuestionSetView {
  id: string;
  title: string;
  kind: SetKind;
  section: SectionId | null;
  exam: string | null;
  year: number | null;
  examProfileId: string | null;
  durationMin: number | null;
  questionCount: number;
  version: number;
  status: string;
  releaseAt: number;
  isSample: boolean;
  isAi: boolean;
}

export function toQuestionView(row: QuestionRow): QuestionView {
  return {
    id: row.id,
    setId: row.setId,
    position: row.position,
    section: row.section as SectionId,
    topic: row.topic as TopicId,
    difficulty: row.difficulty,
    question: row.question,
    passage: row.passage ?? null,
    match: row.match ?? null,
    options: row.options,
    correctKey: row.correctKey,
    explanation: row.explanation ?? null,
    source: row.source,
    lawVersionNote: row.lawVersionNote,
    isSample: row.reviewStatus === 'sample',
    isAi: row.reviewStatus === 'ai_verified',
    isPyq: /^TG-\d{4}-/.test(row.setId),
  };
}

export function toSetView(row: QuestionSetRow): QuestionSetView {
  return {
    id: row.id,
    title: row.title,
    kind: row.kind as SetKind,
    section: (row.section as SectionId | null) ?? null,
    exam: row.exam,
    year: row.year,
    examProfileId: row.examProfileId,
    durationMin: row.durationMin,
    questionCount: row.questionCount,
    version: row.version,
    status: row.status,
    releaseAt: row.releaseAt,
    isSample: row.isSample,
    isAi: row.isAi,
  };
}

export function setToRow(set: QuestionSet, syncedAt: number): QuestionSetRow {
  return {
    id: set.id,
    title: set.title,
    kind: set.kind,
    section: set.section,
    exam: set.exam ?? null,
    year: set.year ?? null,
    level: set.level ?? null,
    shift: set.shift ?? null,
    examProfileId: set.examProfileId ?? null,
    durationMin: set.durationMin ?? null,
    questionCount: set.questions.length,
    version: set.version,
    status: set.status,
    releaseAt: Date.parse(set.releaseAt),
    isSample: set.questions.length > 0 && set.questions.every((q) => q.reviewStatus === 'sample'),
    isAi: set.questions.length > 0 && set.questions.some((q) => q.reviewStatus === 'ai_verified'),
    syncedAt,
  };
}

export function questionToRow(q: Question): QuestionRow {
  return {
    id: q.id,
    setId: q.setId,
    position: q.position,
    section: q.section,
    topic: q.topic,
    subtopic: q.subtopic ?? null,
    difficulty: q.difficulty ?? null,
    question: q.question,
    options: q.options,
    correctKey: q.correct,
    explanation: q.explanation ?? null,
    source: q.source ?? null,
    lawVersionNote: q.lawVersionNote ?? null,
    reviewStatus: q.reviewStatus,
    version: q.version,
    passage: q.passage ?? null,
    match: q.match ?? null,
  };
}

export type CardView = ConceptCard & { isSample: boolean; isAi: boolean };

export function toCardView(data: ConceptCard): CardView {
  return { ...data, isSample: data.reviewStatus === 'sample', isAi: data.reviewStatus === 'ai_verified' };
}

export type MaterialView = StudyMaterial & { isSample: boolean; isAi: boolean };

export function toMaterialView(data: StudyMaterial): MaterialView {
  return { ...data, isSample: data.reviewStatus === 'sample', isAi: data.reviewStatus === 'ai_verified' };
}
