/**
 * Imports the bundled starter pack (`assets/seed/seed.json`) on first launch and
 * whenever a newer seed ships in an app update. Runs in one transaction together
 * with the stored seed version, so a crash can never leave half a seed.
 */
import { db } from '@/db/client';
import { notifyDataChanged } from '@/db/events';
import { SeedBundleSchema, type QuestionSet } from '@/domain/content/schema';
import { contentRepo } from '@/repositories/contentRepo';

const SEED_VERSION_KEY = 'seed_version';

export interface SeedResult {
  imported: boolean;
  seedVersion: number;
  sets: number;
  cards: number;
  materials: number;
}

/** Loaded lazily with `require` so the type checker does not parse the whole JSON file. */
function bundledSeed(): unknown {
  return require('@/assets/seed/seed.json');
}

export function importBundledSeed(raw: unknown = bundledSeed()): SeedResult {
  const stored = Number(contentRepo.getMeta(SEED_VERSION_KEY) ?? 0);
  const peekVersion = (raw as { seedVersion?: number }).seedVersion ?? 0;
  if (peekVersion <= stored) return { imported: false, seedVersion: stored, sets: 0, cards: 0, materials: 0 };

  const bundle = SeedBundleSchema.parse(raw);
  const localSets = contentRepo.localSetVersions();
  const localCards = contentRepo.localCardVersions();
  // Never downgrade content that sync already updated.
  const sets: QuestionSet[] = bundle.sets.filter((s) => (localSets.get(s.id) ?? 0) <= s.version);
  const cards = bundle.cards.filter((c) => (localCards.get(c.id) ?? 0) <= c.version);
  const localMaterials = contentRepo.localMaterialVersions();
  const materials = bundle.materials.filter((m) => (localMaterials.get(m.id) ?? 0) <= m.version);
  const now = Date.now();

  db.transaction((tx) => {
    contentRepo.upsertExamProfiles(tx, bundle.examProfiles);
    contentRepo.upsertSets(tx, sets, now);
    contentRepo.upsertCards(tx, cards);
    contentRepo.upsertMaterials(tx, materials);
    contentRepo.setMeta(tx, SEED_VERSION_KEY, String(bundle.seedVersion));
  });
  notifyDataChanged();
  return {
    imported: true,
    seedVersion: bundle.seedVersion,
    sets: sets.length,
    cards: cards.length,
    materials: materials.length,
  };
}
