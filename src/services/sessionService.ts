/** Starting attempts: full papers, section tests, practice, revision and the daily challenge. */
import { eq } from 'drizzle-orm';

import { EXAM } from '@/config/exam';
import { dailyChallengeConfig, learningConfig } from '@/config/learning';
import { db } from '@/db/client';
import { notifyDataChanged } from '@/db/events';
import { dailyChallenges } from '@/db/schema';
import type { SectionId, TopicId } from '@/domain/content/taxonomy';
import { MINUTE_MS, sectionTestDurationMs } from '@/domain/exam/timer';
import type { AttemptMode } from '@/domain/exam/types';
import { pickDailyChallenge, pickPracticeQuestions } from '@/domain/practice/selection';
import { addDays, toDayKey, type DayKey } from '@/lib/day';
import { newId } from '@/lib/id';
import { attemptRepo } from '@/repositories/attemptRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { metaRepo } from '@/repositories/metaRepo';
import { revisionRepo } from '@/repositories/revisionRepo';

import { analyticsService } from './analyticsService';

export const REVISION_SESSION_LIMIT = 25;

interface CreateOptions {
  mode: AttemptMode;
  title: string;
  questionIds: string[];
  setId?: string | null;
  durationMs?: number | null;
}

function createAttempt(opts: CreateOptions): string {
  const now = Date.now();
  const id = newId();
  attemptRepo.create({
    id,
    setId: opts.setId ?? null,
    mode: opts.mode,
    title: opts.title,
    questionIds: opts.questionIds,
    examProfileId: EXAM.profileId,
    startedAt: now,
    deadlineAt: opts.durationMs ? now + opts.durationMs : null,
    durationMs: opts.durationMs ?? null,
    finishedAt: null,
    status: 'IN_PROGRESS',
    isFirstAttempt: opts.setId ? !attemptRepo.hasAttemptedSet(opts.setId) : true,
    currentIndex: 0,
  });
  notifyDataChanged();
  return id;
}

/** NEW = any question (unseen first); PYQ = previous-year TG LAWCET questions only. */
export type PracticeSource = 'NEW' | 'PYQ' | 'WRONG' | 'BOOKMARKED';

export interface PracticeRequest {
  section?: SectionId;
  topic?: TopicId;
  count: number;
  source?: PracticeSource;
  title?: string;
}

export const sessionService = {
  /** A whole set as a mock, a timed section test, or untimed practice. */
  startSet(setId: string, mode: 'MOCK' | 'SECTION' | 'PRACTICE'): string {
    const set = contentRepo.getSet(setId);
    if (!set) throw new Error(`Unknown set ${setId}`);
    const questionIds = contentRepo.questionsForSet(setId).map((q) => q.id);
    let durationMs: number | null = null;
    if (mode === 'MOCK') {
      const profile = contentRepo.examProfile(set.examProfileId ?? EXAM.profileId);
      durationMs = (set.durationMin ?? profile?.durationMin ?? 90) * MINUTE_MS;
    } else if (mode === 'SECTION') {
      durationMs = set.durationMin
        ? set.durationMin * MINUTE_MS
        : sectionTestDurationMs(questionIds.length, learningConfig.sectionTestSecondsPerQuestion);
    }
    return createAttempt({ mode, title: set.title, questionIds, setId, durationMs });
  },

  /** Practice from the bank. Returns null when nothing matches. */
  startPractice(req: PracticeRequest): string | null {
    let ids: string[];
    if (req.source === 'WRONG') {
      ids = attemptRepo.wrongQuestionIds().slice(0, req.count);
    } else if (req.source === 'BOOKMARKED') {
      ids = metaRepo.bookmarkedIds().slice(0, req.count);
    } else {
      const pool = contentRepo.questionPool({
        section: req.section,
        topic: req.topic,
        pyqOnly: req.source === 'PYQ',
      });
      ids = pickPracticeQuestions(pool, {
        count: req.count,
        seenIds: attemptRepo.answeredQuestionIds(),
        seed: newId(),
      }).map((q) => q.id);
    }
    if (ids.length === 0) return null;
    return createAttempt({ mode: 'PRACTICE', title: req.title ?? 'Practice', questionIds: ids });
  },

  /** A specific list of questions, e.g. "retry my wrong answers" from a review. */
  startQuestions(questionIds: string[], title: string): string | null {
    if (questionIds.length === 0) return null;
    return createAttempt({ mode: 'PRACTICE', title, questionIds });
  },

  /** Today's due revision items (capped). */
  startRevision(today: DayKey = toDayKey()): string | null {
    const due = revisionRepo.due(today, REVISION_SESSION_LIMIT);
    if (due.length === 0) return null;
    return createAttempt({
      mode: 'REVISION',
      title: 'Revision',
      questionIds: due.map((d) => d.questionId),
    });
  },

  /** Today's 10-question challenge; the same questions all day. */
  startDailyChallenge(today: DayKey = toDayKey()): string | null {
    const existing = db.select().from(dailyChallenges).where(eq(dailyChallenges.day, today)).get();
    if (existing?.attemptId) {
      const attempt = attemptRepo.get(existing.attemptId);
      if (attempt) return attempt.id;
    }

    let questionIds = existing?.questionIds;
    if (!questionIds) {
      const since = addDays(today, -dailyChallengeConfig.avoidReuseDays);
      const recentIds = new Set(
        db
          .select()
          .from(dailyChallenges)
          .all()
          .filter((c) => c.day >= since)
          .flatMap((c) => c.questionIds),
      );
      const focus = analyticsService.focusTopics();
      questionIds = pickDailyChallenge(contentRepo.questionPool(), {
        mix: dailyChallengeConfig.mix,
        seenIds: attemptRepo.answeredQuestionIds(),
        recentIds,
        focusTopics: new Set(focus),
        maxFocus: dailyChallengeConfig.maxFocusQuestions,
        seed: today,
      }).map((q) => q.id);
    }
    if (questionIds.length === 0) return null;

    const attemptId = createAttempt({ mode: 'CHALLENGE', title: 'Daily challenge', questionIds });
    db.insert(dailyChallenges)
      .values({ day: today, questionIds, attemptId, completedAt: null })
      .onConflictDoUpdate({ target: dailyChallenges.day, set: { attemptId } })
      .run();
    return attemptId;
  },

  challengeStatus(today: DayKey = toDayKey()): 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE' {
    const row = db.select().from(dailyChallenges).where(eq(dailyChallenges.day, today)).get();
    if (!row?.attemptId) return 'NOT_STARTED';
    return row.completedAt ? 'DONE' : 'IN_PROGRESS';
  },

  abandon(attemptId: string) {
    attemptRepo.discard(attemptId);
    notifyDataChanged();
  },
};
