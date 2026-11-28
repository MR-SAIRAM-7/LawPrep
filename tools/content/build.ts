/**
 * Writes validated content to:
 * - content/build/sets/<id>.json, content/build/cards.json, content/build/materials.json,
 *   content/build/manifest.json
 * - assets/seed/seed.json (the starter pack bundled in the app: sets with bundle=yes)
 *
 * The seed version is bumped only when the bundled content actually changes, so
 * the app re-imports the seed only when there is something new.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import type { ConceptCard, QuestionSet, SeedBundle, StudyMaterial } from '../../src/domain/content/schema';

import { paths, rel } from './paths';
import type { ContentBundle } from './validate';

/** Stable JSON (sorted keys) so hashes don't change with key order. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

export const hashOf = (value: unknown) =>
  createHash('sha256').update(stableStringify(value)).digest('hex').slice(0, 16);

/** Hash of a set's content, ignoring its version number. */
export const setHash = ({ version: _v, ...set }: QuestionSet) =>
  hashOf({ ...set, questions: set.questions.map(({ version: _qv, ...q }) => q) });

export const cardHash = ({ version: _v, ...card }: ConceptCard) => hashOf(card);

export const materialHash = ({ version: _v, ...material }: StudyMaterial) => hashOf(material);

function writeJson(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}

export function buildContent(bundle: ContentBundle, opts: { includeSamples: boolean }) {
  const isPublishable = (s: QuestionSet) => s.status !== 'draft';
  const sets = bundle.sets.filter(isPublishable);
  const cards = bundle.cards.filter((c) => opts.includeSamples || c.reviewStatus !== 'sample');
  const materials = bundle.materials.filter((m) => opts.includeSamples || m.reviewStatus !== 'sample');

  fs.rmSync(paths.buildDir, { recursive: true, force: true });
  const manifest = {
    generatedAt: new Date().toISOString(),
    sets: sets.map((s) => ({
      id: s.id,
      hash: setHash(s),
      questions: s.questions.length,
      releaseAt: s.releaseAt,
    })),
    cards: cards.map((c) => ({ id: c.id, hash: cardHash(c) })),
    materials: materials.map((m) => ({ id: m.id, hash: materialHash(m) })),
  };
  for (const set of sets) writeJson(path.join(paths.buildDir, 'sets', `${set.id}.json`), set);
  writeJson(path.join(paths.buildDir, 'cards.json'), cards);
  writeJson(path.join(paths.buildDir, 'materials.json'), materials);
  writeJson(path.join(paths.buildDir, 'exam-profiles.json'), bundle.profiles);
  writeJson(path.join(paths.buildDir, 'manifest.json'), manifest);

  // Starter pack.
  const seedSets = sets
    .filter((s) => bundle.bundleSetIds.has(s.id))
    .filter((s) => opts.includeSamples || s.questions.every((q) => q.reviewStatus !== 'sample'));
  const contentHash = hashOf({ profiles: bundle.profiles, sets: seedSets, cards, materials });
  let seedVersion = 1;
  let generatedAt = new Date().toISOString();
  if (fs.existsSync(paths.seed)) {
    const previous = JSON.parse(fs.readFileSync(paths.seed, 'utf8')) as Partial<SeedBundle>;
    const prevVersion = previous.seedVersion ?? 0;
    const unchanged = previous.contentHash === contentHash;
    seedVersion = unchanged ? Math.max(prevVersion, 1) : prevVersion + 1;
    // An unchanged seed stays byte-identical, so CI can check it is up to date.
    if (unchanged && previous.generatedAt) generatedAt = previous.generatedAt;
  }
  const seed = {
    seedVersion,
    contentHash,
    generatedAt,
    examProfiles: bundle.profiles,
    sets: seedSets,
    cards,
    materials,
  };
  writeJson(paths.seed, seed);

  console.log(
    `Built ${sets.length} sets, ${cards.length} cards, ${materials.length} materials → ${rel(paths.buildDir)}\n` +
      `Seed v${seedVersion}: ${seedSets.length} sets, ${seedSets.reduce((n, s) => n + s.questions.length, 0)} questions → ${rel(paths.seed)}`,
  );
  return { seedVersion, sets, cards, materials };
}
