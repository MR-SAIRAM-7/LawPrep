/**
 * Content sync with the LawPrep backend: manifest → diff → download → upsert in one transaction.
 *
 * The manifest lists every released set, card and study note with its version, so the phone
 * downloads only what is new or changed (including corrections and retirements). History
 * tables are never touched: fixing an answer key re-scores old results automatically.
 */
import { isSyncConfigured } from '@/config/env';
import { db } from '@/db/client';
import { notifyDataChanged } from '@/db/events';
import {
  ConceptCardSchema,
  ExamProfileSchema,
  QuestionSetSchema,
  StudyMaterialSchema,
  type ConceptCard,
  type ExamProfile,
  type QuestionSet,
  type StudyMaterial,
} from '@/domain/content/schema';
import { diffHeaders } from '@/domain/content/sync';
import { contentRepo, type AnnouncementRecord } from '@/repositories/contentRepo';
import { getSettings } from '@/stores/settings';

import { reportService } from './reportService';
import { refreshTaxonomy } from './taxonomyService';
import { api } from './remote/api';

export interface SyncResult {
  status: 'OK' | 'SKIPPED' | 'ERROR';
  newSets: number;
  updatedSets: number;
  cards: number;
  materials: number;
  invalid: string[];
  error?: string;
}

/** Background syncs at most this often; pull-to-refresh and "Check now" force one. */
const MIN_INTERVAL_MS = 60 * 60 * 1000;

const EMPTY: Omit<SyncResult, 'status'> = { newSets: 0, updatedSets: 0, cards: 0, materials: 0, invalid: [] };

let running: Promise<SyncResult> | null = null;

export const syncService = {
  sync(opts: { force?: boolean } = {}): Promise<SyncResult> {
    if (!isSyncConfigured()) return Promise.resolve({ status: 'SKIPPED', ...EMPTY });
    const last = getSettings().lastSyncAt ?? 0;
    if (!opts.force && Date.now() - last < MIN_INTERVAL_MS) {
      return Promise.resolve({ status: 'SKIPPED', ...EMPTY });
    }
    running ??= run().finally(() => {
      running = null;
    });
    return running;
  },
};

function parseEach<T>(items: unknown[], parse: (v: unknown) => T | null, invalid: string[]): T[] {
  const out: T[] = [];
  for (const item of items) {
    const parsed = parse(item);
    if (parsed) out.push(parsed);
    else invalid.push(String((item as { id?: unknown })?.id ?? 'unknown'));
  }
  return out;
}

async function run(): Promise<SyncResult> {
  const invalid: string[] = [];
  try {
    const manifest = await api.manifest();

    const setDiff = diffHeaders(manifest.sets, contentRepo.localSetVersions());
    const cardDiff = diffHeaders(manifest.cards, contentRepo.localCardVersions());
    const materialDiff = diffHeaders(manifest.materials, contentRepo.localMaterialVersions());

    const [rawSets, rawCards, rawMaterials] = await Promise.all([
      setDiff.download.length ? api.sets(setDiff.download) : Promise.resolve([]),
      cardDiff.download.length ? api.cards(cardDiff.download) : Promise.resolve([]),
      materialDiff.download.length ? api.materials(materialDiff.download) : Promise.resolve([]),
    ]);

    const sets = parseEach<QuestionSet>(rawSets, (v) => QuestionSetSchema.safeParse(v).data ?? null, invalid);
    const cards = parseEach<ConceptCard>(
      rawCards,
      (v) => ConceptCardSchema.safeParse(v).data ?? null,
      invalid,
    );
    const materials = parseEach<StudyMaterial>(
      rawMaterials,
      (v) => StudyMaterialSchema.safeParse(v).data ?? null,
      invalid,
    );
    const profiles = parseEach<ExamProfile>(
      manifest.examProfiles,
      (v) => ExamProfileSchema.safeParse(v).data ?? null,
      invalid,
    );
    const cardStatus = new Map(manifest.cards.map((h) => [h.id, h.status]));
    const materialStatus = new Map(manifest.materials.map((h) => [h.id, h.status]));
    const announcements: AnnouncementRecord[] = manifest.announcements.map((a) => ({
      id: a.id,
      title: a.title,
      body: a.body,
      link: a.link,
      publishAt: Date.parse(a.publishAt),
      expiresAt: a.expiresAt ? Date.parse(a.expiresAt) : null,
    }));

    const now = Date.now();
    db.transaction((tx) => {
      contentRepo.upsertExamProfiles(tx, profiles);
      contentRepo.upsertSets(tx, sets, now);
      contentRepo.upsertCards(tx, cards, cardStatus);
      contentRepo.upsertMaterials(tx, materials, materialStatus);
      contentRepo.replaceAnnouncements(tx, announcements);
    });
    getSettings().update({ lastSyncAt: now });
    refreshTaxonomy();
    notifyDataChanged();

    // Problem reports written while offline go out with the next successful sync.
    await reportService.flush().catch(() => undefined);

    const newSets = sets.filter((s) => setDiff.newIds.includes(s.id) && s.kind !== 'card_check').length;
    return {
      status: 'OK',
      newSets,
      updatedSets: sets.length - sets.filter((s) => setDiff.newIds.includes(s.id)).length,
      cards: cards.length,
      materials: materials.length,
      invalid,
    };
  } catch (e) {
    return { status: 'ERROR', ...EMPTY, invalid, error: e instanceof Error ? e.message : String(e) };
  }
}
