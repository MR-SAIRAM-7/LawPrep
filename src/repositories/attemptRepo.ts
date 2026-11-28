/** Attempts and responses: her history. Never modified by sync. */
import { and, desc, eq, inArray, isNotNull, ne } from 'drizzle-orm';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';

import { db, type Executor } from '@/db/client';
import { attempts, questions, responses } from '@/db/schema';
import { isCorrect } from '@/domain/exam/scoring';
import type { AttemptMode, AttemptStatus, Confidence, ErrorTag } from '@/domain/exam/types';

export type AttemptRow = InferSelectModel<typeof attempts>;
export type NewAttempt = InferInsertModel<typeof attempts>;
export type ResponseRow = InferSelectModel<typeof responses>;

export interface Attempt extends Omit<AttemptRow, 'mode' | 'status'> {
  mode: AttemptMode;
  status: AttemptStatus;
}

export interface SavedResponse extends Omit<ResponseRow, 'confidence' | 'errorTag'> {
  confidence: Confidence | null;
  errorTag: ErrorTag | null;
}

const toAttempt = (r: AttemptRow): Attempt => r as Attempt;
const toResponse = (r: ResponseRow): SavedResponse => r as SavedResponse;

export const attemptRepo = {
  create(attempt: NewAttempt, tx: Executor = db) {
    tx.insert(attempts).values(attempt).run();
  },

  get(id: string): Attempt | undefined {
    const row = db.select().from(attempts).where(eq(attempts.id, id)).get();
    return row ? toAttempt(row) : undefined;
  },

  /** The most recent unfinished attempt, if any. */
  inProgress(): Attempt | undefined {
    const row = db
      .select()
      .from(attempts)
      .where(eq(attempts.status, 'IN_PROGRESS'))
      .orderBy(desc(attempts.startedAt))
      .get();
    return row ? toAttempt(row) : undefined;
  },

  listSubmitted(opts: { modes?: readonly AttemptMode[]; limit?: number } = {}): Attempt[] {
    const q = db
      .select()
      .from(attempts)
      .where(
        and(
          eq(attempts.status, 'SUBMITTED'),
          opts.modes ? inArray(attempts.mode, [...opts.modes]) : undefined,
        ),
      )
      .orderBy(desc(attempts.finishedAt));
    return (opts.limit ? q.limit(opts.limit) : q).all().map(toAttempt);
  },

  /** Whether any earlier attempt of this set exists (decides `isFirstAttempt`). */
  hasAttemptedSet(setId: string): boolean {
    return Boolean(db.select({ id: attempts.id }).from(attempts).where(eq(attempts.setId, setId)).get());
  },

  setCurrentIndex(attemptId: string, index: number) {
    db.update(attempts).set({ currentIndex: index }).where(eq(attempts.id, attemptId)).run();
  },

  markSubmitted(tx: Executor, attemptId: string, finishedAt: number) {
    tx.update(attempts).set({ status: 'SUBMITTED', finishedAt }).where(eq(attempts.id, attemptId)).run();
  },

  discard(attemptId: string) {
    db.transaction((tx) => {
      tx.delete(responses).where(eq(responses.attemptId, attemptId)).run();
      tx.delete(attempts).where(eq(attempts.id, attemptId)).run();
    });
  },

  // ── Responses ──
  responses(attemptId: string, tx: Executor = db): SavedResponse[] {
    return tx.select().from(responses).where(eq(responses.attemptId, attemptId)).all().map(toResponse);
  },

  upsertResponse(r: InferInsertModel<typeof responses>, tx: Executor = db) {
    tx.insert(responses)
      .values(r)
      .onConflictDoUpdate({ target: [responses.attemptId, responses.questionId], set: r })
      .run();
  },

  setErrorTag(attemptId: string, questionId: string, errorTag: ErrorTag | null) {
    db.update(responses)
      .set({ errorTag, updatedAt: Date.now() })
      .where(and(eq(responses.attemptId, attemptId), eq(responses.questionId, questionId)))
      .run();
  },

  /** Question ids that appeared in any submitted attempt other than `exceptAttemptId`. */
  exposedQuestionIds(
    questionIds: readonly string[],
    exceptAttemptId: string,
    tx: Executor = db,
  ): Set<string> {
    const out = new Set<string>();
    for (let i = 0; i < questionIds.length; i += 500) {
      const part = questionIds.slice(i, i + 500);
      const rows = tx
        .selectDistinct({ id: responses.questionId })
        .from(responses)
        .innerJoin(attempts, eq(attempts.id, responses.attemptId))
        .where(
          and(
            eq(attempts.status, 'SUBMITTED'),
            ne(attempts.id, exceptAttemptId),
            inArray(responses.questionId, part),
          ),
        )
        .all();
      rows.forEach((r) => out.add(r.id));
    }
    return out;
  },

  /** Every question she has answered at least once (for "unseen first" selection). */
  answeredQuestionIds(): Set<string> {
    return new Set(
      db
        .selectDistinct({ id: responses.questionId })
        .from(responses)
        .where(isNotNull(responses.selectedKey))
        .all()
        .map((r) => r.id),
    );
  },

  /** Latest submitted response per question that was wrong or skipped. */
  wrongQuestionIds(limit = 200): string[] {
    const rows = db
      .select({
        questionId: responses.questionId,
        selectedKey: responses.selectedKey,
        correctKey: questions.correctKey,
        visited: responses.visited,
      })
      .from(responses)
      .innerJoin(attempts, eq(attempts.id, responses.attemptId))
      .innerJoin(questions, eq(questions.id, responses.questionId))
      .where(eq(attempts.status, 'SUBMITTED'))
      .orderBy(desc(responses.updatedAt))
      .all();
    const latest = new Map<string, (typeof rows)[number]>();
    for (const r of rows) if (!latest.has(r.questionId)) latest.set(r.questionId, r);
    return [...latest.values()]
      .filter((r) => r.visited && !isCorrect(r.selectedKey, r.correctKey))
      .slice(0, limit)
      .map((r) => r.questionId);
  },
};
