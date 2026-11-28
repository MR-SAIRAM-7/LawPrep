/** Read and write access to content: exam profiles, sets, questions, cards, announcements. */
import { and, asc, count, desc, eq, gt, inArray, isNull, lte, or } from 'drizzle-orm';

import { db, type Executor } from '@/db/client';
import {
  questionToRow,
  setToRow,
  toCardView,
  toQuestionView,
  toSetView,
  type CardView,
  type QuestionSetView,
  type QuestionView,
} from '@/db/mappers';
import {
  announcements,
  appMeta,
  cardQuestionLinks,
  conceptCards,
  examProfiles,
  questions,
  questionSets,
} from '@/db/schema';
import type { ConceptCard, ExamProfile, QuestionSet, SetKind } from '@/domain/content/schema';
import type { SectionId, TopicId } from '@/domain/content/taxonomy';

const CHUNK = 500;

function chunks<T>(items: readonly T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const visibleSet = (now: number) =>
  and(eq(questionSets.status, 'published'), lte(questionSets.releaseAt, now));

export interface PoolItem {
  id: string;
  section: SectionId;
  topic: TopicId;
}

export interface Announcement {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  publishAt: number;
}

export interface AnnouncementRecord extends Announcement {
  expiresAt: number | null;
}

export const contentRepo = {
  // ── Sets and questions ──
  listSets(opts: { kinds?: readonly SetKind[]; now?: number } = {}): QuestionSetView[] {
    const now = opts.now ?? Date.now();
    return db
      .select()
      .from(questionSets)
      .where(and(visibleSet(now), opts.kinds ? inArray(questionSets.kind, [...opts.kinds]) : undefined))
      .orderBy(desc(questionSets.releaseAt), asc(questionSets.title))
      .all()
      .map(toSetView);
  },

  getSet(id: string): QuestionSetView | undefined {
    const row = db.select().from(questionSets).where(eq(questionSets.id, id)).get();
    return row ? toSetView(row) : undefined;
  },

  questionsForSet(setId: string): QuestionView[] {
    return db
      .select()
      .from(questions)
      .where(eq(questions.setId, setId))
      .orderBy(asc(questions.position))
      .all()
      .map(toQuestionView);
  },

  /** Questions by id, in the order given. Missing ids are skipped. */
  questionsByIds(ids: readonly string[]): QuestionView[] {
    const byId = new Map<string, QuestionView>();
    for (const part of chunks(ids)) {
      for (const row of db.select().from(questions).where(inArray(questions.id, part)).all()) {
        byId.set(row.id, toQuestionView(row));
      }
    }
    return ids.map((id) => byId.get(id)).filter((q): q is QuestionView => Boolean(q));
  },

  /** Candidate questions for practice from visible sets. */
  questionPool(filter: { section?: SectionId; topic?: TopicId } = {}, now = Date.now()): PoolItem[] {
    return db
      .select({ id: questions.id, section: questions.section, topic: questions.topic })
      .from(questions)
      .innerJoin(questionSets, eq(questionSets.id, questions.setId))
      .where(
        and(
          visibleSet(now),
          filter.section ? eq(questions.section, filter.section) : undefined,
          filter.topic ? eq(questions.topic, filter.topic) : undefined,
        ),
      )
      .all() as PoolItem[];
  },

  topicCounts(now = Date.now()): { section: SectionId; topic: TopicId; count: number }[] {
    return db
      .select({ section: questions.section, topic: questions.topic, count: count() })
      .from(questions)
      .innerJoin(questionSets, eq(questionSets.id, questions.setId))
      .where(visibleSet(now))
      .groupBy(questions.section, questions.topic)
      .all() as { section: SectionId; topic: TopicId; count: number }[];
  },

  // ── Exam profiles ──
  examProfile(id: string): ExamProfile | undefined {
    return db.select().from(examProfiles).where(eq(examProfiles.id, id)).get()?.data;
  },

  listExamProfiles(): ExamProfile[] {
    return db
      .select()
      .from(examProfiles)
      .all()
      .map((r) => r.data);
  },

  // ── Concept cards ──
  listCards(filter: { topic?: TopicId } = {}): CardView[] {
    return db
      .select()
      .from(conceptCards)
      .where(
        and(
          eq(conceptCards.status, 'published'),
          filter.topic ? eq(conceptCards.topic, filter.topic) : undefined,
        ),
      )
      .orderBy(asc(conceptCards.section), asc(conceptCards.topic), asc(conceptCards.titleEn))
      .all()
      .map((r) => toCardView(r.data));
  },

  getCard(id: string): CardView | undefined {
    const row = db.select().from(conceptCards).where(eq(conceptCards.id, id)).get();
    return row ? toCardView(row.data) : undefined;
  },

  cardsForQuestion(questionId: string): CardView[] {
    return db
      .selectDistinct({ data: conceptCards.data })
      .from(cardQuestionLinks)
      .innerJoin(conceptCards, eq(conceptCards.id, cardQuestionLinks.cardId))
      .where(and(eq(cardQuestionLinks.questionId, questionId), eq(conceptCards.status, 'published')))
      .all()
      .map((r) => toCardView(r.data));
  },

  // ── Versions for seed/sync diffs ──
  localSetVersions(): Map<string, number> {
    return new Map(
      db
        .select({ id: questionSets.id, version: questionSets.version })
        .from(questionSets)
        .all()
        .map((r) => [r.id, r.version]),
    );
  },

  localCardVersions(): Map<string, number> {
    return new Map(
      db
        .select({ id: conceptCards.id, version: conceptCards.version })
        .from(conceptCards)
        .all()
        .map((r) => [r.id, r.version]),
    );
  },

  // ── Writes (call inside a transaction) ──
  upsertExamProfiles(tx: Executor, profiles: readonly ExamProfile[]) {
    for (const p of profiles) {
      const row = { id: p.id, data: p, version: p.version };
      tx.insert(examProfiles).values(row).onConflictDoUpdate({ target: examProfiles.id, set: row }).run();
    }
  },

  upsertSets(tx: Executor, sets: readonly QuestionSet[], syncedAt: number) {
    for (const set of sets) {
      const setRow = setToRow(set, syncedAt);
      tx.insert(questionSets)
        .values(setRow)
        .onConflictDoUpdate({ target: questionSets.id, set: setRow })
        .run();
      for (const q of set.questions) {
        const row = questionToRow(q);
        tx.insert(questions).values(row).onConflictDoUpdate({ target: questions.id, set: row }).run();
      }
    }
  },

  upsertCards(tx: Executor, cards: readonly ConceptCard[]) {
    for (const card of cards) {
      const row = {
        id: card.id,
        section: card.section,
        topic: card.topic,
        titleEn: card.title.en,
        data: card,
        reviewStatus: card.reviewStatus,
        status: 'published',
        version: card.version,
      };
      tx.insert(conceptCards).values(row).onConflictDoUpdate({ target: conceptCards.id, set: row }).run();
      tx.delete(cardQuestionLinks).where(eq(cardQuestionLinks.cardId, card.id)).run();
      const links = [
        ...card.questionIds.map((questionId) => ({ cardId: card.id, questionId, role: 'PRACTICE' })),
        ...card.quickCheckIds.map((questionId) => ({ cardId: card.id, questionId, role: 'QUICK_CHECK' })),
      ];
      for (const part of chunks(links, 100)) {
        if (part.length) tx.insert(cardQuestionLinks).values(part).onConflictDoNothing().run();
      }
    }
  },

  // ── Announcements ──
  replaceAnnouncements(tx: Executor, list: readonly AnnouncementRecord[]) {
    tx.delete(announcements).run();
    for (const a of list) tx.insert(announcements).values(a).run();
  },

  activeAnnouncement(now = Date.now()): Announcement | undefined {
    return db
      .select({
        id: announcements.id,
        title: announcements.title,
        body: announcements.body,
        link: announcements.link,
        publishAt: announcements.publishAt,
      })
      .from(announcements)
      .where(
        and(
          lte(announcements.publishAt, now),
          or(isNull(announcements.expiresAt), gt(announcements.expiresAt, now)),
        ),
      )
      .orderBy(desc(announcements.publishAt))
      .get();
  },

  // ── App meta ──
  getMeta(key: string, tx: Executor = db): string | undefined {
    return tx.select().from(appMeta).where(eq(appMeta.key, key)).get()?.value;
  },

  setMeta(tx: Executor, key: string, value: string) {
    tx.insert(appMeta)
      .values({ key, value })
      .onConflictDoUpdate({ target: appMeta.key, set: { value } })
      .run();
  },
};
