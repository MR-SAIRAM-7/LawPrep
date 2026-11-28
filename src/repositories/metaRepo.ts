/** Per-question personal data: bookmarks and notes. */
import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { questionMeta } from '@/db/schema';

export interface QuestionMeta {
  bookmarked: boolean;
  note: string | null;
}

const EMPTY: QuestionMeta = { bookmarked: false, note: null };

export const metaRepo = {
  get(questionId: string): QuestionMeta {
    const row = db.select().from(questionMeta).where(eq(questionMeta.questionId, questionId)).get();
    return row ? { bookmarked: row.bookmarked, note: row.note } : EMPTY;
  },

  all(): Map<string, QuestionMeta> {
    return new Map(
      db
        .select()
        .from(questionMeta)
        .all()
        .map((r) => [r.questionId, { bookmarked: r.bookmarked, note: r.note }]),
    );
  },

  bookmarkedIds(): string[] {
    return db
      .select({ id: questionMeta.questionId })
      .from(questionMeta)
      .where(eq(questionMeta.bookmarked, true))
      .all()
      .map((r) => r.id);
  },

  save(questionId: string, patch: Partial<QuestionMeta>) {
    const next = { ...metaRepo.get(questionId), ...patch };
    const row = { questionId, ...next, updatedAt: Date.now() };
    db.insert(questionMeta)
      .values(row)
      .onConflictDoUpdate({ target: questionMeta.questionId, set: row })
      .run();
  },
};
