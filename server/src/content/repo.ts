/**
 * Content storage: the only module that reads or writes content tables.
 *
 * Visibility matches what the phone may see: sets that are published or retired and whose
 * `release_at` has passed; cards and materials that are published or retired. Drafts and
 * future sets never leave the server through the public API.
 */
import { and, asc, count, desc, eq, gt, inArray, isNull, like, lte, or, sql } from 'drizzle-orm';

import type { Db, Executor } from '../db/client';
import {
  announcements,
  conceptCards,
  examProfiles,
  questions,
  questionSets,
  studyMaterials,
  type ContentOrigin,
  type PublishStatus,
} from '../db/schema';
import { conflict } from '../lib/errors';
import { hashOf, normalise, sha256, stemHash } from '../lib/hash';

import {
  ConceptCardSchema,
  QuestionSetSchema,
  StudyMaterialSchema,
  type ConceptCard,
  type ExamProfile,
  type Question,
  type QuestionSet,
  type StudyMaterial,
} from './shared';

type SetRow = typeof questionSets.$inferSelect;
type QuestionRow = typeof questions.$inferSelect;

const VISIBLE_STATUSES: PublishStatus[] = ['published', 'retired'];
const MAX_BATCH = 50;

const visibleSet = (now: Date) =>
  and(inArray(questionSets.status, VISIBLE_STATUSES), lte(questionSets.releaseAt, now));

// ───────────────────────────── Mapping ─────────────────────────────

export function rowToQuestion(row: QuestionRow): Question {
  return {
    id: row.id,
    setId: row.setId,
    position: row.position,
    section: row.section as Question['section'],
    topic: row.topic as Question['topic'],
    subtopic: row.subtopic ?? undefined,
    difficulty: (row.difficulty as Question['difficulty']) ?? undefined,
    question: row.question,
    passage: row.passage ?? undefined,
    match: row.match ?? undefined,
    options: row.options,
    correct: row.correctKey as Question['correct'],
    explanation: row.explanation ?? undefined,
    source: row.source ?? undefined,
    lawVersionNote: row.lawVersionNote ?? undefined,
    reviewStatus: row.reviewStatus as Question['reviewStatus'],
    version: row.version,
  };
}

export function rowsToSet(set: SetRow, rows: QuestionRow[]): QuestionSet {
  return {
    id: set.id,
    title: set.title,
    kind: set.kind as QuestionSet['kind'],
    section: (set.section as QuestionSet['section']) ?? null,
    exam: set.exam ?? undefined,
    year: set.year ?? undefined,
    level: (set.level as QuestionSet['level']) ?? undefined,
    shift: set.shift ?? undefined,
    examProfileId: set.examProfileId ?? undefined,
    durationMin: set.durationMin ?? undefined,
    releaseAt: set.releaseAt.toISOString(),
    status: set.status,
    version: set.version,
    questions: rows.sort((a, b) => a.position - b.position).map(rowToQuestion),
  };
}

/** Hash of a set's content, ignoring version numbers and status/release (those don't change content). */
export const setContentHash = (set: QuestionSet) => {
  const { version: _v, status: _s, releaseAt: _r, ...rest } = set;
  return hashOf({ ...rest, questions: set.questions.map(({ version: _qv, ...q }) => q) });
};
export const cardContentHash = ({ version: _v, ...card }: ConceptCard) => hashOf(card);
export const materialContentHash = ({ version: _v, ...m }: StudyMaterial) => hashOf(m);
export const titleHash = (title: string) => sha256(normalise(title)).slice(0, 24);

// ───────────────────────────── Public reads ─────────────────────────────

export interface Header {
  id: string;
  version: number;
  status: string;
}

export interface AnnouncementView {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  publishAt: string;
  expiresAt: string | null;
}

export interface Manifest {
  serverTime: string;
  examProfiles: ExamProfile[];
  sets: Header[];
  cards: Header[];
  materials: Header[];
  announcements: AnnouncementView[];
}

export async function manifest(db: Db, now = new Date()): Promise<Manifest> {
  const [profiles, sets, cards, materials, live] = await Promise.all([
    db.select({ data: examProfiles.data, version: examProfiles.version }).from(examProfiles),
    db
      .select({ id: questionSets.id, version: questionSets.version, status: questionSets.status })
      .from(questionSets)
      .where(visibleSet(now))
      .orderBy(asc(questionSets.id)),
    db
      .select({ id: conceptCards.id, version: conceptCards.version, status: conceptCards.status })
      .from(conceptCards)
      .where(inArray(conceptCards.status, VISIBLE_STATUSES))
      .orderBy(asc(conceptCards.id)),
    db
      .select({ id: studyMaterials.id, version: studyMaterials.version, status: studyMaterials.status })
      .from(studyMaterials)
      .where(inArray(studyMaterials.status, VISIBLE_STATUSES))
      .orderBy(asc(studyMaterials.id)),
    liveAnnouncements(db, now),
  ]);
  return {
    serverTime: now.toISOString(),
    examProfiles: profiles.map((p) => ({ ...p.data, version: p.version })),
    sets,
    cards,
    materials,
    announcements: live,
  };
}

export async function liveAnnouncements(db: Executor, now = new Date()): Promise<AnnouncementView[]> {
  const rows = await db
    .select()
    .from(announcements)
    .where(
      and(
        lte(announcements.publishAt, now),
        or(isNull(announcements.expiresAt), gt(announcements.expiresAt, now)),
      ),
    )
    .orderBy(desc(announcements.publishAt))
    .limit(5);
  return rows.map((a) => ({
    id: String(a.id),
    title: a.title,
    body: a.body,
    link: a.link,
    publishAt: a.publishAt.toISOString(),
    expiresAt: a.expiresAt?.toISOString() ?? null,
  }));
}

async function loadSets(db: Executor, setRows: SetRow[]): Promise<QuestionSet[]> {
  if (!setRows.length) return [];
  const rows = await db
    .select()
    .from(questions)
    .where(
      inArray(
        questions.setId,
        setRows.map((s) => s.id),
      ),
    );
  const bySet = new Map<string, QuestionRow[]>();
  for (const r of rows) bySet.set(r.setId, [...(bySet.get(r.setId) ?? []), r]);
  return setRows.map((s) => rowsToSet(s, bySet.get(s.id) ?? []));
}

/** Released sets with their questions (for the phone). Unknown or hidden ids are skipped. */
export async function visibleSetsByIds(db: Db, ids: readonly string[], now = new Date()) {
  const wanted = [...new Set(ids)].slice(0, MAX_BATCH);
  if (!wanted.length) return [];
  const setRows = await db
    .select()
    .from(questionSets)
    .where(and(inArray(questionSets.id, wanted), visibleSet(now)));
  return loadSets(db, setRows);
}

export async function visibleCardsByIds(db: Db, ids: readonly string[]): Promise<ConceptCard[]> {
  const wanted = [...new Set(ids)].slice(0, MAX_BATCH);
  if (!wanted.length) return [];
  const rows = await db
    .select({ data: conceptCards.data, version: conceptCards.version })
    .from(conceptCards)
    .where(and(inArray(conceptCards.id, wanted), inArray(conceptCards.status, VISIBLE_STATUSES)));
  return rows.map((r) => ({ ...r.data, version: r.version }));
}

export async function visibleMaterialsByIds(db: Db, ids: readonly string[]): Promise<StudyMaterial[]> {
  const wanted = [...new Set(ids)].slice(0, MAX_BATCH);
  if (!wanted.length) return [];
  const rows = await db
    .select({ data: studyMaterials.data, version: studyMaterials.version })
    .from(studyMaterials)
    .where(and(inArray(studyMaterials.id, wanted), inArray(studyMaterials.status, VISIBLE_STATUSES)));
  return rows.map((r) => ({ ...r.data, version: r.version }));
}

// ───────────────────────────── Admin reads ─────────────────────────────

export async function getSet(db: Executor, id: string): Promise<(QuestionSet & { meta: SetMeta }) | null> {
  const row = await db.select().from(questionSets).where(eq(questionSets.id, id)).limit(1);
  if (!row[0]) return null;
  const [set] = await loadSets(db, row);
  return { ...set, meta: setMeta(row[0]) };
}

export interface SetMeta {
  origin: ContentOrigin;
  contentHash: string | null;
  generationRunId: string | null;
  createdAt: string;
  updatedAt: string;
}

const setMeta = (r: SetRow): SetMeta => ({
  origin: r.origin,
  contentHash: r.contentHash,
  generationRunId: r.generationRunId,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

export async function listSets(
  db: Db,
  filter: { status?: PublishStatus; origin?: ContentOrigin; limit: number; offset: number },
) {
  const where = and(
    filter.status ? eq(questionSets.status, filter.status) : undefined,
    filter.origin ? eq(questionSets.origin, filter.origin) : undefined,
  );
  const [rows, total] = await Promise.all([
    db
      .select()
      .from(questionSets)
      .where(where)
      .orderBy(desc(questionSets.createdAt))
      .limit(filter.limit)
      .offset(filter.offset),
    db.select({ n: count() }).from(questionSets).where(where),
  ]);
  return {
    total: total[0]?.n ?? 0,
    items: rows.map((r) => ({
      id: r.id,
      title: r.title,
      kind: r.kind,
      section: r.section,
      questionCount: r.questionCount,
      version: r.version,
      status: r.status,
      releaseAt: r.releaseAt.toISOString(),
      ...setMeta(r),
    })),
  };
}

/**
 * Cards and materials live in two tables with identical columns. Drizzle can't type a union
 * of tables, so both are handled through the cards table's type; `docTable` picks the real one.
 */
type DocTable = typeof conceptCards;
export type DocKind = 'cards' | 'materials';
export const docTable = (kind: DocKind): DocTable =>
  kind === 'cards' ? conceptCards : (studyMaterials as unknown as DocTable);

export async function listDocs(
  db: Db,
  kind: DocKind,
  filter: { status?: PublishStatus; origin?: ContentOrigin; limit: number; offset: number },
) {
  const table = docTable(kind);
  const where = and(
    filter.status ? eq(table.status, filter.status) : undefined,
    filter.origin ? eq(table.origin, filter.origin) : undefined,
  );
  const [rows, total] = await Promise.all([
    db
      .select()
      .from(table)
      .where(where)
      .orderBy(desc(table.createdAt))
      .limit(filter.limit)
      .offset(filter.offset),
    db.select({ n: count() }).from(table).where(where),
  ]);
  return {
    total: total[0]?.n ?? 0,
    items: rows.map((r) => ({
      id: r.id,
      section: r.section,
      topic: r.topic,
      title: r.data.title.en,
      reviewStatus: r.data.reviewStatus,
      version: r.version,
      status: r.status,
      origin: r.origin,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    })),
  };
}

// ───────────────────────────── Writes ─────────────────────────────

export type SaveAction = 'create' | 'update' | 'unchanged';

export interface SaveOptions {
  origin: ContentOrigin;
  generationSlot?: string | null;
  generationRunId?: string | null;
  /** Overrides the status in the object (e.g. generated content waiting for review). */
  status?: PublishStatus;
}

export interface SaveResult {
  id: string;
  action: SaveAction;
  version: number;
}

/** New rows start at 1; any change (content, status or release time) bumps the version. */
const nextVersion = (existing: { version: number } | undefined, changed: boolean) =>
  !existing ? 1 : changed ? existing.version + 1 : existing.version;

/**
 * Inserts or updates a set and its questions in the caller's transaction. The version is
 * bumped only when content changed. Questions can't be removed from an existing set:
 * phones may hold attempts on them (retire the set instead).
 */
export async function saveSet(tx: Executor, input: QuestionSet, opts: SaveOptions): Promise<SaveResult> {
  const set = QuestionSetSchema.parse(input);
  const status = opts.status ?? set.status;
  const hash = setContentHash(set);
  const releaseAt = new Date(set.releaseAt);
  const [existing] = await tx
    .select({
      version: questionSets.version,
      contentHash: questionSets.contentHash,
      status: questionSets.status,
      releaseAt: questionSets.releaseAt,
    })
    .from(questionSets)
    .where(eq(questionSets.id, set.id))
    .limit(1);

  if (existing) {
    const current = await tx.select({ id: questions.id }).from(questions).where(eq(questions.setId, set.id));
    const incoming = new Set(set.questions.map((q) => q.id));
    const removed = current.filter((q) => !incoming.has(q.id)).map((q) => q.id);
    if (removed.length) {
      throw conflict(`Set ${set.id} would lose questions ${removed.join(', ')}; retire the set instead`);
    }
  }

  const contentChanged = !existing || existing.contentHash !== hash;
  const metaChanged =
    !existing || existing.status !== status || existing.releaseAt.getTime() !== releaseAt.getTime();
  const version = nextVersion(existing, contentChanged || metaChanged);
  if (!contentChanged && !metaChanged) return { id: set.id, action: 'unchanged', version };

  const row = {
    id: set.id,
    title: set.title,
    kind: set.kind,
    section: set.section,
    exam: set.exam ?? null,
    year: set.year ?? null,
    level: set.level ?? null,
    shift: set.shift ?? null,
    examProfileId: set.examProfileId ?? null,
    durationMin: set.durationMin ? Math.round(set.durationMin) : null,
    questionCount: set.questions.length,
    version,
    contentHash: hash,
    status,
    releaseAt,
    origin: opts.origin,
    ...(opts.generationSlot !== undefined ? { generationSlot: opts.generationSlot } : {}),
    ...(opts.generationRunId !== undefined ? { generationRunId: opts.generationRunId } : {}),
  };
  await tx.insert(questionSets).values(row).onConflictDoUpdate({ target: questionSets.id, set: row });

  if (contentChanged) {
    for (const q of set.questions) {
      const qRow = {
        id: q.id,
        setId: set.id,
        position: q.position,
        section: q.section,
        topic: q.topic,
        subtopic: q.subtopic ?? null,
        difficulty: q.difficulty ?? null,
        question: q.question,
        passage: q.passage ?? null,
        match: q.match ?? null,
        options: q.options,
        correctKey: q.correct,
        explanation: q.explanation ?? null,
        source: q.source ?? null,
        lawVersionNote: q.lawVersionNote ?? null,
        reviewStatus: q.reviewStatus,
        version,
        stemHash: stemHash(q.question.en, q.passage?.text.en),
      };
      await tx.insert(questions).values(qRow).onConflictDoUpdate({ target: questions.id, set: qRow });
    }
  }
  return { id: set.id, action: existing ? 'update' : 'create', version };
}

async function saveDoc(
  tx: Executor,
  kind: DocKind,
  doc: ConceptCard | StudyMaterial,
  hash: string,
  opts: SaveOptions,
): Promise<SaveResult> {
  const status = opts.status ?? 'published';
  const table = docTable(kind);
  const [existing] = await tx
    .select({ version: table.version, contentHash: table.contentHash, status: table.status })
    .from(table)
    .where(eq(table.id, doc.id))
    .limit(1);
  const changed = !existing || existing.contentHash !== hash || existing.status !== status;
  const version = nextVersion(existing, changed);
  if (!changed) return { id: doc.id, action: 'unchanged', version };
  const row = {
    id: doc.id,
    section: doc.section,
    topic: doc.topic,
    titleHash: titleHash(doc.title.en),
    version,
    contentHash: hash,
    status,
    origin: opts.origin,
    data: { ...doc, version } as ConceptCard,
    ...(opts.generationSlot !== undefined ? { generationSlot: opts.generationSlot } : {}),
    ...(opts.generationRunId !== undefined ? { generationRunId: opts.generationRunId } : {}),
  };
  await tx.insert(table).values(row).onConflictDoUpdate({ target: table.id, set: row });
  return { id: doc.id, action: existing ? 'update' : 'create', version };
}

export function saveCard(tx: Executor, input: ConceptCard, opts: SaveOptions) {
  const card = ConceptCardSchema.parse(input);
  return saveDoc(tx, 'cards', card, cardContentHash(card), opts);
}

export function saveMaterial(tx: Executor, input: StudyMaterial, opts: SaveOptions) {
  const material = StudyMaterialSchema.parse(input);
  return saveDoc(tx, 'materials', material, materialContentHash(material), opts);
}

export async function saveExamProfile(tx: Executor, profile: ExamProfile): Promise<SaveResult> {
  const { totalQuestions: _t, version: _v, ...content } = profile;
  const hash = hashOf(content);
  const [existing] = await tx
    .select({ version: examProfiles.version, contentHash: examProfiles.contentHash })
    .from(examProfiles)
    .where(eq(examProfiles.id, profile.id))
    .limit(1);
  if (existing && existing.contentHash === hash) {
    return { id: profile.id, action: 'unchanged', version: existing.version };
  }
  // Respect an explicit higher version from the content repo.
  const version = Math.max(nextVersion(existing, true), profile.version);
  const row = { id: profile.id, version, contentHash: hash, data: { ...profile, version } };
  await tx.insert(examProfiles).values(row).onConflictDoUpdate({ target: examProfiles.id, set: row });
  return { id: profile.id, action: existing ? 'update' : 'create', version };
}

// ───────────────────────────── Status changes ─────────────────────────────

/** Changes a set's status; bumps its version so phones pick up the change. */
export async function setSetStatus(tx: Executor, id: string, status: PublishStatus, releaseAt?: Date) {
  const res = await tx
    .update(questionSets)
    .set({
      status,
      version: sql`${questionSets.version} + 1`,
      ...(releaseAt ? { releaseAt } : {}),
    })
    .where(eq(questionSets.id, id))
    .returning({ id: questionSets.id, version: questionSets.version, status: questionSets.status });
  return res[0] ?? null;
}

export async function setDocStatus(tx: Executor, kind: DocKind, id: string, status: PublishStatus) {
  const table = docTable(kind);
  const res = await tx
    .update(table)
    .set({ status, version: sql`${table.version} + 1` })
    .where(eq(table.id, id))
    .returning({ id: table.id, version: table.version, status: table.status, data: table.data });
  const row = res[0];
  if (!row) return null;
  // Keep the version inside the JSON in step with the column.
  await tx
    .update(table)
    .set({ data: { ...row.data, version: row.version } })
    .where(eq(table.id, id));
  return { id: row.id, version: row.version, status: row.status };
}

// ───────────────────────────── Generation support ─────────────────────────────

export interface TopicCoverage {
  topic: string;
  section: string;
  questions: number;
  cards: number;
  materials: number;
}

/** Published content per topic: the generator fills the thinnest topics first. */
export async function topicCoverage(db: Executor): Promise<Map<string, TopicCoverage>> {
  const [q, c, m] = await Promise.all([
    db
      .select({ section: questions.section, topic: questions.topic, n: count() })
      .from(questions)
      .innerJoin(questionSets, eq(questionSets.id, questions.setId))
      .where(inArray(questionSets.status, ['published', 'draft']))
      .groupBy(questions.section, questions.topic),
    db
      .select({ section: conceptCards.section, topic: conceptCards.topic, n: count() })
      .from(conceptCards)
      .where(inArray(conceptCards.status, ['published', 'draft']))
      .groupBy(conceptCards.section, conceptCards.topic),
    db
      .select({ section: studyMaterials.section, topic: studyMaterials.topic, n: count() })
      .from(studyMaterials)
      .where(inArray(studyMaterials.status, ['published', 'draft']))
      .groupBy(studyMaterials.section, studyMaterials.topic),
  ]);
  const out = new Map<string, TopicCoverage>();
  const entry = (section: string, topic: string) => {
    const e = out.get(topic) ?? { topic, section, questions: 0, cards: 0, materials: 0 };
    out.set(topic, e);
    return e;
  };
  for (const r of q) entry(r.section, r.topic).questions += r.n;
  for (const r of c) entry(r.section, r.topic).cards += r.n;
  for (const r of m) entry(r.section, r.topic).materials += r.n;
  return out;
}

/** Recent question stems in a topic, so the generator can avoid repeating them. */
export async function recentStems(db: Executor, topics: readonly string[], limit = 40): Promise<string[]> {
  if (!topics.length) return [];
  const rows = await db
    .select({ q: questions.question })
    .from(questions)
    .where(inArray(questions.topic, [...topics]))
    .orderBy(desc(questions.createdAt))
    .limit(limit);
  return rows.map((r) => r.q.en);
}

export async function recentTitles(
  db: Executor,
  kind: DocKind,
  topic: string,
  limit = 30,
): Promise<string[]> {
  const table = docTable(kind);
  const rows = await db
    .select({ data: table.data })
    .from(table)
    .where(eq(table.topic, topic))
    .orderBy(desc(table.createdAt))
    .limit(limit);
  return rows.map((r) => r.data.title.en);
}

export async function existingStemHashes(db: Executor, hashes: readonly string[]): Promise<Set<string>> {
  if (!hashes.length) return new Set();
  const rows = await db
    .select({ h: questions.stemHash })
    .from(questions)
    .where(inArray(questions.stemHash, [...hashes]));
  return new Set(rows.map((r) => r.h));
}

export async function existingTitleHashes(db: Executor, kind: DocKind, hashes: readonly string[]) {
  const table = docTable(kind);
  if (!hashes.length) return new Set<string>();
  const rows = await db
    .select({ h: table.titleHash })
    .from(table)
    .where(inArray(table.titleHash, [...hashes]));
  return new Set(rows.map((r) => r.h));
}

/** Published question ids for a topic (newest first), to link from cards and materials. */
export async function questionIdsForTopic(db: Executor, topic: string, limit = 12): Promise<string[]> {
  const rows = await db
    .select({ id: questions.id })
    .from(questions)
    .innerJoin(questionSets, eq(questionSets.id, questions.setId))
    .where(and(eq(questions.topic, topic), eq(questionSets.status, 'published')))
    .orderBy(desc(questions.createdAt))
    .limit(limit);
  return rows.map((r) => r.id);
}

export async function cardIdsForTopic(db: Executor, topic: string, limit = 6): Promise<string[]> {
  const rows = await db
    .select({ id: conceptCards.id })
    .from(conceptCards)
    .where(and(eq(conceptCards.topic, topic), eq(conceptCards.status, 'published')))
    .orderBy(desc(conceptCards.createdAt))
    .limit(limit);
  return rows.map((r) => r.id);
}

/** Next free two-digit sequence for ids starting with `prefix` (e.g. `AI-LAW-261128-`). */
export async function nextSequence(db: Executor, table: 'sets' | 'cards' | 'materials', prefix: string) {
  const t = table === 'sets' ? questionSets : table === 'cards' ? conceptCards : studyMaterials;
  const rows = await db
    .select({ id: t.id })
    .from(t)
    .where(like(t.id, `${prefix}%`));
  const used = rows.map((r) => Number(r.id.slice(prefix.length, prefix.length + 2))).filter(Number.isFinite);
  return (used.length ? Math.max(...used) : 0) + 1;
}

export async function slotExists(db: Executor, slot: string): Promise<boolean> {
  const [a, b, c] = await Promise.all([
    db
      .select({ id: questionSets.id })
      .from(questionSets)
      .where(eq(questionSets.generationSlot, slot))
      .limit(1),
    db
      .select({ id: conceptCards.id })
      .from(conceptCards)
      .where(eq(conceptCards.generationSlot, slot))
      .limit(1),
    db
      .select({ id: studyMaterials.id })
      .from(studyMaterials)
      .where(eq(studyMaterials.generationSlot, slot))
      .limit(1),
  ]);
  return a.length + b.length + c.length > 0;
}

export async function countMocks(db: Executor): Promise<number> {
  const [r] = await db
    .select({ n: count() })
    .from(questionSets)
    .where(and(eq(questionSets.kind, 'mock'), eq(questionSets.origin, 'ai')));
  return r?.n ?? 0;
}

// ───────────────────────────── Previous-year questions ─────────────────────────────

/** Tagged previous-year TG LAWCET questions per topic: the real paper's topic mix. */
export async function pyqTopicCounts(db: Executor): Promise<Map<string, number>> {
  const rows = await db
    .select({ topic: questions.topic, n: count() })
    .from(questions)
    .innerJoin(questionSets, eq(questionSets.id, questions.setId))
    .where(eq(questionSets.kind, 'pyq_paper'))
    .groupBy(questions.topic);
  return new Map(rows.map((r) => [r.topic, r.n]));
}

export interface PyqExample {
  topic: string;
  question: string;
  options: string[];
  answer: string;
  source: string | null;
}

/** A few random previous-year questions on these topics, used as style examples. */
export async function pyqExamples(db: Executor, topics: readonly string[], limit = 6): Promise<PyqExample[]> {
  if (!topics.length) return [];
  const rows = await db
    .select({
      topic: questions.topic,
      question: questions.question,
      options: questions.options,
      correctKey: questions.correctKey,
      source: questions.source,
    })
    .from(questions)
    .innerJoin(questionSets, eq(questionSets.id, questions.setId))
    .where(
      and(
        eq(questionSets.kind, 'pyq_paper'),
        inArray(questions.topic, [...topics]),
        isNull(questions.passage),
      ),
    )
    .orderBy(sql`random()`)
    .limit(limit);
  return rows.map((r) => {
    const idx = r.options.findIndex((o) => o.key === r.correctKey);
    return {
      topic: r.topic,
      question: r.question.en,
      options: r.options.map((o) => o.text.en),
      answer: String(idx + 1),
      source: r.source,
    };
  });
}
