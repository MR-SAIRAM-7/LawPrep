/**
 * Submitting an attempt, in one transaction:
 * 1. fill in a response row for every question (unanswered ones too),
 * 2. mark first exposures,
 * 3. schedule or review revision items,
 * 4. mark the attempt submitted,
 * 5. record learning events for XP, streaks and badges.
 */
import { eq } from 'drizzle-orm';

import { learningConfig } from '@/config/learning';
import { db } from '@/db/client';
import { notifyDataChanged } from '@/db/events';
import { dailyChallenges } from '@/db/schema';
import { isCorrect } from '@/domain/exam/scoring';
import type { LearningEvent, XpEntry } from '@/domain/gamification/xp';
import { cycleKey, enqueue, isDue, review } from '@/domain/revision/leitner';
import { toDayKey } from '@/lib/day';
import { attemptRepo } from '@/repositories/attemptRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { revisionRepo } from '@/repositories/revisionRepo';

import { gamificationService } from './gamificationService';

const intervals = learningConfig.revisionIntervalsDays;

export const submitService = {
  submit(attemptId: string, now = Date.now()): void {
    const attempt = attemptRepo.get(attemptId);
    if (!attempt || attempt.status === 'SUBMITTED') return;

    const questions = contentRepo.questionsByIds(attempt.questionIds);
    const today = toDayKey(now);
    const before = safely(() => gamificationService.snapshot(today));
    let awarded: XpEntry[] = [];
    const events: LearningEvent[] = [];
    let answered = 0;

    db.transaction((tx) => {
      const saved = new Map(attemptRepo.responses(attemptId, tx).map((r) => [r.questionId, r]));
      const exposed = attemptRepo.exposedQuestionIds(attempt.questionIds, attemptId, tx);

      questions.forEach((q, i) => {
        const r = saved.get(q.id);
        const selectedKey = r?.selectedKey ?? null;
        const firstExposure = !exposed.has(q.id);
        const correct = isCorrect(selectedKey, q.correctKey);
        attemptRepo.upsertResponse(
          {
            attemptId,
            questionId: q.id,
            position: i + 1,
            selectedKey,
            keyAtAnswer: r?.keyAtAnswer ?? (selectedKey ? q.correctKey : null),
            confidence: r?.confidence ?? null,
            timeSpentMs: r?.timeSpentMs ?? 0,
            flagged: r?.flagged ?? false,
            visited: r?.visited ?? false,
            errorTag: r?.errorTag ?? null,
            answeredAt: r?.answeredAt ?? null,
            updatedAt: now,
            firstExposure,
          },
          tx,
        );

        if (selectedKey != null) {
          answered += 1;
          events.push({
            type: 'RESPONSE',
            at: r?.answeredAt ?? now,
            attemptId,
            questionId: q.id,
            correct,
            firstExposure,
          });
        }

        const item = revisionRepo.get(q.id, tx);
        if (attempt.mode === 'REVISION') {
          if (item && isDue(item, today)) {
            revisionRepo.save(review(item, correct, today, intervals), tx);
            if (correct) {
              events.push({ type: 'REVISION_CLEARED', at: now, questionId: q.id, cycle: cycleKey(item) });
            }
          }
        } else if (!correct && (selectedKey != null || r?.visited)) {
          revisionRepo.save(enqueue(item, q.id, selectedKey ? 'WRONG' : 'SKIPPED', today, intervals), tx);
        }
      });

      attemptRepo.markSubmitted(tx, attemptId, now);

      if (attempt.mode === 'CHALLENGE') {
        tx.update(dailyChallenges)
          .set({ completedAt: now })
          .where(eq(dailyChallenges.attemptId, attemptId))
          .run();
        events.push({ type: 'CHALLENGE_DONE', at: now, day: today });
      }

      const isFullMock = attempt.mode === 'MOCK' && questions.length >= 100;
      if (isFullMock && attempt.setId) {
        events.push({ type: 'MOCK_DONE', at: now, setId: attempt.setId, attemptId });
      }

      awarded = gamificationService.record(tx, {
        attempt,
        events,
        answered,
        today,
        isFullMock,
        totalQuestions: questions.length,
      });
    });

    // Rewards are presentation only: a problem here must never undo a submitted attempt.
    if (before) {
      safely(() =>
        gamificationService.saveReward(attemptId, before, gamificationService.snapshot(today), awarded),
      );
    }
    notifyDataChanged();
  },
};

function safely<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}
