/** Builds flattened facts for the pure analytics functions in `domain/analytics`. */
import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { attempts, questions, responses } from '@/db/schema';
import type { ResponseFact } from '@/domain/analytics/facts';
import type { MockResult } from '@/domain/analytics/metrics';
import type { SectionId, TopicId } from '@/domain/content/taxonomy';
import { isCorrect } from '@/domain/exam/scoring';
import type { AttemptMode, Confidence, ErrorTag } from '@/domain/exam/types';
import { toDayKey } from '@/lib/day';

export const analyticsRepo = {
  /** Every response in a submitted attempt, joined with the *current* answer key. */
  facts(): ResponseFact[] {
    return db
      .select({
        attemptId: responses.attemptId,
        attemptMode: attempts.mode,
        startedAt: attempts.startedAt,
        questionId: responses.questionId,
        section: questions.section,
        topic: questions.topic,
        selectedKey: responses.selectedKey,
        correctKey: questions.correctKey,
        timeSpentMs: responses.timeSpentMs,
        firstExposure: responses.firstExposure,
        answeredAt: responses.answeredAt,
        errorTag: responses.errorTag,
        confidence: responses.confidence,
      })
      .from(responses)
      .innerJoin(attempts, eq(attempts.id, responses.attemptId))
      .innerJoin(questions, eq(questions.id, responses.questionId))
      .where(eq(attempts.status, 'SUBMITTED'))
      .all()
      .map(({ startedAt, ...r }) => ({
        ...r,
        attemptMode: r.attemptMode as AttemptMode,
        sessionDay: toDayKey(startedAt),
        section: r.section as SectionId,
        topic: r.topic as TopicId,
        errorTag: r.errorTag as ErrorTag | null,
        confidence: r.confidence as Confidence | null,
      }));
  },

  /** Scores of submitted full mocks, recomputed from the current keys. */
  mockResults(): MockResult[] {
    const rows = db
      .select({
        attemptId: attempts.id,
        finishedAt: attempts.finishedAt,
        isFirstAttempt: attempts.isFirstAttempt,
        total: attempts.questionIds,
        selectedKey: responses.selectedKey,
        correctKey: questions.correctKey,
      })
      .from(attempts)
      .leftJoin(responses, eq(responses.attemptId, attempts.id))
      .leftJoin(questions, eq(questions.id, responses.questionId))
      .where(eq(attempts.mode, 'MOCK'))
      .all()
      .filter((r) => r.finishedAt != null);

    const byAttempt = new Map<string, MockResult>();
    for (const r of rows) {
      const m =
        byAttempt.get(r.attemptId) ??
        ({
          attemptId: r.attemptId,
          finishedAt: r.finishedAt!,
          score: 0,
          total: r.total.length,
          isFirstAttempt: r.isFirstAttempt,
        } satisfies MockResult);
      if (r.correctKey && isCorrect(r.selectedKey, r.correctKey)) m.score += 1;
      byAttempt.set(r.attemptId, m);
    }
    return [...byAttempt.values()];
  },

  /** Days with at least one submitted attempt (fallback consistency signal). */
  activeDays(): string[] {
    return [
      ...new Set(
        db
          .select({ finishedAt: attempts.finishedAt })
          .from(attempts)
          .where(eq(attempts.status, 'SUBMITTED'))
          .all()
          .filter((r) => r.finishedAt != null)
          .map((r) => toDayKey(r.finishedAt!)),
      ),
    ];
  },
};
