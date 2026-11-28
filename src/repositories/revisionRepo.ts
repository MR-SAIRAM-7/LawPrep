/** Leitner revision items. Scheduling rules live in `domain/revision/leitner`. */
import { and, asc, count, eq, lte } from 'drizzle-orm';

import { db, type Executor } from '@/db/client';
import { revisionItems } from '@/db/schema';
import type { RevisionItem, RevisionOrigin, RevisionStatus } from '@/domain/revision/leitner';
import type { DayKey } from '@/lib/day';

type Row = typeof revisionItems.$inferSelect;

const toItem = (r: Row): RevisionItem => ({
  ...r,
  origin: r.origin as RevisionOrigin,
  status: r.status as RevisionStatus,
});

export const revisionRepo = {
  get(questionId: string, tx: Executor = db): RevisionItem | undefined {
    const row = tx.select().from(revisionItems).where(eq(revisionItems.questionId, questionId)).get();
    return row ? toItem(row) : undefined;
  },

  due(today: DayKey, limit = 50): RevisionItem[] {
    return db
      .select()
      .from(revisionItems)
      .where(and(eq(revisionItems.status, 'OPEN'), lte(revisionItems.dueDay, today)))
      .orderBy(asc(revisionItems.dueDay), asc(revisionItems.box))
      .limit(limit)
      .all()
      .map(toItem);
  },

  dueCount(today: DayKey): number {
    return (
      db
        .select({ n: count() })
        .from(revisionItems)
        .where(and(eq(revisionItems.status, 'OPEN'), lte(revisionItems.dueDay, today)))
        .get()?.n ?? 0
    );
  },

  openCount(): number {
    return (
      db.select({ n: count() }).from(revisionItems).where(eq(revisionItems.status, 'OPEN')).get()?.n ?? 0
    );
  },

  save(item: RevisionItem, tx: Executor = db) {
    tx.insert(revisionItems)
      .values(item)
      .onConflictDoUpdate({ target: revisionItems.questionId, set: item })
      .run();
  },
};
