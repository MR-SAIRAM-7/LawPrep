/**
 * Imports human-authored content sent by `npm run content:upload` (tools/content/upload.ts).
 *
 * Only reviewed content is accepted: sets whose every question is `reviewed`, and reviewed
 * cards and materials. Samples and drafts are skipped. Everything is written in one
 * transaction; a dry run executes the same writes and rolls them back, so the reported
 * versions are exactly what a real import would produce.
 */
import { z } from 'zod';

import type { Db } from '../db/client';

import { saveCard, saveExamProfile, saveMaterial, saveSet, type SaveAction } from './repo';
import {
  ConceptCardSchema,
  ExamProfileSchema,
  QuestionSetSchema,
  StudyMaterialSchema,
  type ConceptCard,
  type ExamProfile,
  type QuestionSet,
  type StudyMaterial,
} from './shared';

export const ImportBodySchema = z.object({
  profiles: z.array(z.unknown()).max(20).default([]),
  sets: z.array(z.unknown()).max(500).default([]),
  cards: z.array(z.unknown()).max(2000).default([]),
  materials: z.array(z.unknown()).max(2000).default([]),
});
export type ImportBody = z.infer<typeof ImportBodySchema>;

export interface ImportItem {
  id: string;
  action: SaveAction | 'skipped';
  version?: number;
  reason?: string;
}

export interface ImportResult {
  dryRun: boolean;
  profiles: ImportItem[];
  sets: ImportItem[];
  cards: ImportItem[];
  materials: ImportItem[];
}

class DryRunRollback extends Error {}

const idOf = (value: unknown) =>
  value && typeof value === 'object' && 'id' in value ? String((value as { id: unknown }).id) : '(no id)';

function parseAll<T>(schema: z.ZodType<T>, values: unknown[], skipped: ImportItem[]): T[] {
  const out: T[] = [];
  for (const value of values) {
    const r = schema.safeParse(value);
    if (r.success) out.push(r.data);
    else
      skipped.push({
        id: idOf(value),
        action: 'skipped',
        reason: r.error.issues
          .slice(0, 3)
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('; '),
      });
  }
  return out;
}

export async function importBundle(
  db: Db,
  body: ImportBody,
  opts: { dryRun: boolean },
): Promise<ImportResult> {
  const result: ImportResult = { dryRun: opts.dryRun, profiles: [], sets: [], cards: [], materials: [] };

  const profiles = parseAll<ExamProfile>(ExamProfileSchema, body.profiles, result.profiles);
  const sets = parseAll<QuestionSet>(QuestionSetSchema, body.sets, result.sets);
  const cards = parseAll<ConceptCard>(ConceptCardSchema, body.cards, result.cards);
  const materials = parseAll<StudyMaterial>(StudyMaterialSchema, body.materials, result.materials);

  try {
    await db.transaction(async (tx) => {
      for (const p of profiles) {
        const r = await saveExamProfile(tx, p);
        result.profiles.push(r);
      }
      for (const set of sets) {
        if (set.status === 'draft') {
          result.sets.push({ id: set.id, action: 'skipped', reason: 'draft sets are not uploaded' });
          continue;
        }
        const unreviewed = set.questions.filter((q) => q.reviewStatus !== 'reviewed');
        if (!set.questions.length || unreviewed.length) {
          result.sets.push({
            id: set.id,
            action: 'skipped',
            reason: `${unreviewed.length} of ${set.questions.length} questions are not reviewed`,
          });
          continue;
        }
        result.sets.push(await saveSet(tx, set, { origin: 'authored' }));
      }
      for (const card of cards) {
        if (card.reviewStatus !== 'reviewed') {
          result.cards.push({ id: card.id, action: 'skipped', reason: 'card is not reviewed' });
          continue;
        }
        result.cards.push(await saveCard(tx, card, { origin: 'authored', status: 'published' }));
      }
      for (const m of materials) {
        if (m.reviewStatus !== 'reviewed') {
          result.materials.push({ id: m.id, action: 'skipped', reason: 'material is not reviewed' });
          continue;
        }
        result.materials.push(await saveMaterial(tx, m, { origin: 'authored', status: 'published' }));
      }
      if (opts.dryRun) throw new DryRunRollback();
    });
  } catch (e) {
    if (!(e instanceof DryRunRollback)) throw e;
  }
  return result;
}
