/**
 * Content sync: list → diff → download → upsert in one transaction.
 *
 * The set list is small, so it is fetched whole and compared with local versions.
 * This catches sets uploaded early with a future `release_at` (an "updated since"
 * query would miss them). History tables are never touched.
 */
import { isSyncConfigured } from '@/config/env';
import { db } from '@/db/client';
import { notifyDataChanged } from '@/db/events';
import {
  ConceptCardSchema,
  ExamProfileSchema,
  QuestionSetSchema,
  type ConceptCard,
  type QuestionSet,
} from '@/domain/content/schema';
import { contentRepo, type AnnouncementRecord } from '@/repositories/contentRepo';
import { getSettings } from '@/stores/settings';

import { supabaseRest, type RemoteQuestion, type RemoteSet } from './remote/supabaseRest';

export interface SyncResult {
  status: 'OK' | 'SKIPPED' | 'ERROR';
  newSets: number;
  updatedSets: number;
  cards: number;
  invalid: string[];
  error?: string;
}

const MIN_INTERVAL_MS = 3 * 60 * 60 * 1000;

function toQuestionSet(set: RemoteSet, questions: RemoteQuestion[]): QuestionSet {
  return QuestionSetSchema.parse({
    id: set.id,
    title: set.title,
    kind: set.kind,
    section: set.section,
    exam: set.exam ?? undefined,
    year: set.year ?? undefined,
    level: set.level ?? undefined,
    shift: set.shift ?? undefined,
    examProfileId: set.exam_profile_id ?? undefined,
    durationMin: set.duration_min ?? undefined,
    releaseAt: set.release_at,
    status: set.status,
    version: set.version,
    questions: questions.map((q) => ({
      id: q.id,
      setId: q.set_id,
      position: q.position,
      section: q.section,
      topic: q.topic,
      subtopic: q.subtopic ?? undefined,
      difficulty: q.difficulty ?? undefined,
      question: q.question,
      passage: q.passage ?? undefined,
      match: q.match ?? undefined,
      options: q.options,
      correct: q.correct_key,
      explanation: q.explanation ?? undefined,
      source: q.source ?? undefined,
      lawVersionNote: q.law_version_note ?? undefined,
      reviewStatus: q.review_status,
      version: q.version,
    })),
  });
}

let running: Promise<SyncResult> | null = null;

export const syncService = {
  /** Runs a sync unless one ran recently (pass `force` for pull-to-refresh). */
  sync(opts: { force?: boolean } = {}): Promise<SyncResult> {
    const empty = { newSets: 0, updatedSets: 0, cards: 0, invalid: [] };
    if (!isSyncConfigured()) return Promise.resolve({ status: 'SKIPPED', ...empty });
    const last = getSettings().lastSyncAt ?? 0;
    if (!opts.force && Date.now() - last < MIN_INTERVAL_MS) {
      return Promise.resolve({ status: 'SKIPPED', ...empty });
    }
    running ??= run().finally(() => {
      running = null;
    });
    return running;
  },
};

async function run(): Promise<SyncResult> {
  const invalid: string[] = [];
  try {
    const localSets = contentRepo.localSetVersions();
    const headers = await supabaseRest.setHeaders();
    const changed = headers.filter((h) => (localSets.get(h.id) ?? 0) < h.version);
    const newSets = changed.filter((h) => !localSets.has(h.id)).length;

    const sets: QuestionSet[] = [];
    if (changed.length) {
      for (const set of await supabaseRest.sets(changed.map((c) => c.id))) {
        try {
          sets.push(toQuestionSet(set, await supabaseRest.questionsForSet(set.id)));
        } catch {
          invalid.push(set.id);
        }
      }
    }

    const localCards = contentRepo.localCardVersions();
    const cardHeaders = await supabaseRest.cardHeaders();
    const changedCards = cardHeaders.filter((h) => (localCards.get(h.id) ?? 0) < h.version);
    const cards: ConceptCard[] = [];
    if (changedCards.length) {
      for (const c of await supabaseRest.cards(changedCards.map((h) => h.id))) {
        const parsed = ConceptCardSchema.safeParse(c.data);
        if (parsed.success) cards.push({ ...parsed.data, version: c.version });
        else invalid.push(c.id);
      }
    }

    const profiles = (await supabaseRest.examProfiles())
      .map((p) => ExamProfileSchema.safeParse(p.data))
      .filter((p) => p.success)
      .map((p) => p.data);

    const announcements: AnnouncementRecord[] = (await supabaseRest.announcements()).map((a) => ({
      id: String(a.id),
      title: a.title,
      body: a.body,
      link: a.link,
      publishAt: Date.parse(a.publish_at),
      expiresAt: a.expires_at ? Date.parse(a.expires_at) : null,
    }));

    const now = Date.now();
    db.transaction((tx) => {
      contentRepo.upsertExamProfiles(tx, profiles);
      contentRepo.upsertSets(tx, sets, now);
      contentRepo.upsertCards(tx, cards);
      contentRepo.replaceAnnouncements(tx, announcements);
    });
    getSettings().update({ lastSyncAt: now });
    notifyDataChanged();

    return { status: 'OK', newSets, updatedSets: sets.length - newSets, cards: cards.length, invalid };
  } catch (e) {
    return {
      status: 'ERROR',
      newSets: 0,
      updatedSets: 0,
      cards: 0,
      invalid,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
