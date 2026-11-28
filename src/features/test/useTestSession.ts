/**
 * In-memory state of the running test, persisted to SQLite on every change so
 * nothing is lost if the app is killed. Timing is accumulated per question.
 */
import { create } from 'zustand';

import type { QuestionView } from '@/db/mappers';
import type { Confidence } from '@/domain/exam/types';
import { MODE_BEHAVIOUR } from '@/domain/exam/types';
import { attemptRepo, type Attempt } from '@/repositories/attemptRepo';
import { contentRepo } from '@/repositories/contentRepo';
import { submitService } from '@/services/submitService';

export interface DraftResponse {
  questionId: string;
  selectedKey: string | null;
  keyAtAnswer: string | null;
  confidence: Confidence | null;
  timeSpentMs: number;
  flagged: boolean;
  visited: boolean;
  answeredAt: number | null;
}

interface Pending {
  key: string;
  confidence: Confidence | null;
}

interface TestSessionState {
  attempt: Attempt | null;
  questions: QuestionView[];
  responses: Record<string, DraftResponse>;
  /** Instant-feedback modes: a choice is pending until "Check answer". */
  pending: Record<string, Pending>;
  index: number;
  enteredAt: number;

  load: (attemptId: string) => boolean;
  goTo: (index: number) => void;
  select: (key: string) => void;
  setConfidence: (c: Confidence) => void;
  check: () => void;
  toggleFlag: () => void;
  clear: () => void;
  flushTime: () => void;
  submit: () => void;
  reset: () => void;
}

const blank = (questionId: string): DraftResponse => ({
  questionId,
  selectedKey: null,
  keyAtAnswer: null,
  confidence: null,
  timeSpentMs: 0,
  flagged: false,
  visited: false,
  answeredAt: null,
});

export const useTestSession = create<TestSessionState>()((set, get) => {
  /** Writes one response to SQLite. */
  const persist = (r: DraftResponse) => {
    const { attempt, questions } = get();
    if (!attempt) return;
    attemptRepo.upsertResponse({
      attemptId: attempt.id,
      questionId: r.questionId,
      position: questions.findIndex((q) => q.id === r.questionId) + 1,
      selectedKey: r.selectedKey,
      keyAtAnswer: r.keyAtAnswer,
      confidence: r.confidence,
      timeSpentMs: Math.round(r.timeSpentMs),
      flagged: r.flagged,
      visited: r.visited,
      errorTag: null,
      answeredAt: r.answeredAt,
      updatedAt: Date.now(),
      firstExposure: false,
    });
  };

  const update = (questionId: string, patch: Partial<DraftResponse>) => {
    const current = get().responses[questionId] ?? blank(questionId);
    const next = { ...current, ...patch };
    set({ responses: { ...get().responses, [questionId]: next } });
    persist(next);
    return next;
  };

  const currentQuestion = () => {
    const { questions, index } = get();
    return questions[index];
  };

  const instant = () => {
    const mode = get().attempt?.mode;
    return mode ? MODE_BEHAVIOUR[mode].instantFeedback : false;
  };

  return {
    attempt: null,
    questions: [],
    responses: {},
    pending: {},
    index: 0,
    enteredAt: Date.now(),

    load: (attemptId) => {
      const attempt = attemptRepo.get(attemptId);
      if (!attempt) return false;
      const questions = contentRepo.questionsByIds(attempt.questionIds);
      const responses: Record<string, DraftResponse> = {};
      for (const r of attemptRepo.responses(attemptId)) {
        responses[r.questionId] = {
          questionId: r.questionId,
          selectedKey: r.selectedKey,
          keyAtAnswer: r.keyAtAnswer,
          confidence: r.confidence,
          timeSpentMs: r.timeSpentMs,
          flagged: r.flagged,
          visited: r.visited,
          answeredAt: r.answeredAt,
        };
      }
      const index = Math.min(attempt.currentIndex, Math.max(0, questions.length - 1));
      set({ attempt, questions, responses, pending: {}, index, enteredAt: Date.now() });
      if (attempt.status === 'IN_PROGRESS' && questions[index])
        update(questions[index].id, { visited: true });
      return true;
    },

    flushTime: () => {
      const q = currentQuestion();
      const { enteredAt, attempt } = get();
      if (!q || attempt?.status !== 'IN_PROGRESS') return;
      const now = Date.now();
      const spent = (get().responses[q.id]?.timeSpentMs ?? 0) + Math.max(0, now - enteredAt);
      set({ enteredAt: now });
      update(q.id, { timeSpentMs: spent });
    },

    goTo: (index) => {
      const { questions, attempt } = get();
      if (!attempt || index < 0 || index >= questions.length) return;
      get().flushTime();
      set({ index, enteredAt: Date.now() });
      attemptRepo.setCurrentIndex(attempt.id, index);
      update(questions[index].id, { visited: true });
    },

    select: (key) => {
      const q = currentQuestion();
      if (!q) return;
      if (instant()) {
        if (get().responses[q.id]?.selectedKey) return; // already checked
        const prev = get().pending[q.id];
        set({ pending: { ...get().pending, [q.id]: { key, confidence: prev?.confidence ?? null } } });
        return;
      }
      const r = get().responses[q.id];
      update(q.id, {
        selectedKey: key,
        keyAtAnswer: q.correctKey,
        answeredAt: r?.answeredAt ?? Date.now(),
      });
    },

    setConfidence: (confidence) => {
      const q = currentQuestion();
      const p = q && get().pending[q.id];
      if (!q || !p) return;
      set({ pending: { ...get().pending, [q.id]: { ...p, confidence } } });
    },

    check: () => {
      const q = currentQuestion();
      const p = q && get().pending[q.id];
      if (!q || !p) return;
      get().flushTime();
      update(q.id, {
        selectedKey: p.key,
        keyAtAnswer: q.correctKey,
        confidence: p.confidence,
        answeredAt: Date.now(),
      });
      const { [q.id]: _done, ...rest } = get().pending;
      set({ pending: rest });
    },

    toggleFlag: () => {
      const q = currentQuestion();
      if (!q) return;
      update(q.id, { flagged: !(get().responses[q.id]?.flagged ?? false) });
    },

    clear: () => {
      const q = currentQuestion();
      if (!q || instant()) return;
      update(q.id, { selectedKey: null, keyAtAnswer: null });
    },

    submit: () => {
      const { attempt } = get();
      if (!attempt || attempt.status !== 'IN_PROGRESS') return;
      get().flushTime();
      submitService.submit(attempt.id);
      set({ attempt: { ...attempt, status: 'SUBMITTED' } });
    },

    reset: () => set({ attempt: null, questions: [], responses: {}, pending: {}, index: 0 }),
  };
});
