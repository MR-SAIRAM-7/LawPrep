/**
 * Uploads validated, human-reviewed content to the LawPrep backend.
 *
 * - Reads LAWPREP_API_URL and LAWPREP_ADMIN_TOKEN from the environment (never commit them).
 * - The backend compares content hashes and bumps a set's, card's or material's `version`
 *   when its content changed, so phones re-download it on their next sync.
 * - Only `reviewed` content is sent; drafts and samples never leave this machine.
 *   The backend enforces the same rule.
 * - `--dry-run` asks the backend what would change without writing anything.
 */
import type { ConceptCard, QuestionSet, StudyMaterial } from '../../src/domain/content/schema';

import type { ContentBundle } from './validate';

interface ImportItem {
  id: string;
  action: 'create' | 'update' | 'unchanged' | 'skipped';
  version?: number;
  reason?: string;
}

interface ImportResult {
  dryRun: boolean;
  profiles: ImportItem[];
  sets: ImportItem[];
  cards: ImportItem[];
  materials: ImportItem[];
}

function config() {
  const url = process.env.LAWPREP_API_URL?.replace(/\/+$/, '');
  const token = process.env.LAWPREP_ADMIN_TOKEN;
  if (!url || !token) {
    throw new Error(
      'Set LAWPREP_API_URL (e.g. https://lawprep-api.onrender.com) and LAWPREP_ADMIN_TOKEN in your shell (see .env.example).',
    );
  }
  return { url, token };
}

const isReviewedSet = (s: QuestionSet) =>
  s.status !== 'draft' && s.questions.length > 0 && s.questions.every((q) => q.reviewStatus === 'reviewed');
const isReviewed = (c: ConceptCard | StudyMaterial) => c.reviewStatus === 'reviewed';

function summarise(label: string, items: ImportItem[]) {
  const changed = items.filter((i) => i.action === 'create' || i.action === 'update');
  const skipped = items.filter((i) => i.action === 'skipped');
  console.log(
    `${label}: ${changed.map((i) => `${i.id}@v${i.version} (${i.action})`).join(', ') || 'no changes'}`,
  );
  for (const s of skipped) console.warn(`  skipped ${s.id}: ${s.reason ?? 'not accepted'}`);
}

export async function uploadContent(bundle: ContentBundle, opts: { dryRun: boolean }) {
  const { url, token } = config();

  const sets = bundle.sets.filter(isReviewedSet);
  const cards = bundle.cards.filter(isReviewed);
  const materials = bundle.materials.filter(isReviewed);
  const left = [
    ...bundle.sets.filter((s) => !isReviewedSet(s)).map((s) => `${s.id} (set not fully reviewed)`),
    ...bundle.cards.filter((c) => !isReviewed(c)).map((c) => `${c.id} (card not reviewed)`),
    ...bundle.materials.filter((m) => !isReviewed(m)).map((m) => `${m.id} (material not reviewed)`),
  ];
  if (left.length) console.warn(`Not uploaded:\n  ${left.join('\n  ')}`);

  const res = await fetch(`${url}/admin/content/import${opts.dryRun ? '?dryRun=true' : ''}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ profiles: bundle.profiles, sets, cards, materials }),
  });
  if (!res.ok) throw new Error(`Upload failed: ${res.status} ${await res.text()}`);
  const result = (await res.json()) as ImportResult;

  summarise('Exam profiles', result.profiles);
  summarise('Sets', result.sets);
  summarise('Cards', result.cards);
  summarise('Materials', result.materials);
  console.log(result.dryRun ? 'Dry run: nothing written.' : 'Upload complete.');
}
