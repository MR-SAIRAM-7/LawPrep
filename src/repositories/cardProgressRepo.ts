/** Concept-card progress. Reading a card never marks a topic as mastered. */
import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { cardProgress } from '@/db/schema';
import { toDayKey, type DayKey } from '@/lib/day';

export type CardStatus = 'NEW' | 'READ' | 'CHECKED';
export type Familiarity = 'STUDIED' | 'NEEDS_REVISION' | 'NEW';

export interface CardProgress {
  status: CardStatus;
  familiarity: Familiarity | null;
}

export const cardProgressRepo = {
  all(): Map<string, CardProgress> {
    return new Map(
      db
        .select()
        .from(cardProgress)
        .all()
        .map((r) => [
          r.cardId,
          { status: r.status as CardStatus, familiarity: r.familiarity as Familiarity | null },
        ]),
    );
  },

  get(cardId: string): CardProgress {
    const r = db.select().from(cardProgress).where(eq(cardProgress.cardId, cardId)).get();
    return r
      ? { status: r.status as CardStatus, familiarity: r.familiarity as Familiarity | null }
      : { status: 'NEW', familiarity: null };
  },

  /** Moves status forward only (NEW → READ → CHECKED). */
  advance(cardId: string, status: CardStatus, now = Date.now()) {
    const order: CardStatus[] = ['NEW', 'READ', 'CHECKED'];
    const current = cardProgressRepo.get(cardId);
    if (order.indexOf(status) <= order.indexOf(current.status)) return;
    const row = {
      cardId,
      status,
      familiarity: current.familiarity,
      readAt: now,
      checkedAt: status === 'CHECKED' ? now : null,
      updatedAt: now,
    };
    db.insert(cardProgress).values(row).onConflictDoUpdate({ target: cardProgress.cardId, set: row }).run();
  },

  /** Cards read (or passed) on this local day; opening a card again does not count twice. */
  readOn(day: DayKey): number {
    return db
      .select({ readAt: cardProgress.readAt })
      .from(cardProgress)
      .all()
      .filter((r) => r.readAt != null && toDayKey(r.readAt) === day).length;
  },

  setFamiliarity(cardId: string, familiarity: Familiarity, now = Date.now()) {
    const current = cardProgressRepo.get(cardId);
    const row = { cardId, status: current.status, familiarity, updatedAt: now };
    db.insert(cardProgress)
      .values(row)
      .onConflictDoUpdate({ target: cardProgress.cardId, set: { familiarity, updatedAt: now } })
      .run();
  },
};
