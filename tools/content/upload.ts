/**
 * Upserts validated content into Supabase with the service-role key.
 *
 * - Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment (never commit them).
 * - Bumps a set's or card's `version` when its content hash changed, so phones re-download it.
 * - Refuses to publish a set unless every question is `reviewed`, and never uploads samples.
 * - `--dry-run` prints what would change without writing.
 */
import type { ConceptCard, ExamProfile, QuestionSet } from '../../src/domain/content/schema';

import { cardHash, setHash } from './build';
import type { ContentBundle } from './validate';

interface RemoteVersion {
  id: string;
  version: number;
  content_hash: string | null;
}

function client() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your shell (see .env.example).');
  }
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

  return {
    async select<T>(path: string): Promise<T[]> {
      const res = await fetch(`${url}/rest/v1/${path}`, { headers });
      if (!res.ok) throw new Error(`GET ${path} → ${res.status} ${await res.text()}`);
      return (await res.json()) as T[];
    },
    async upsert(table: string, rows: unknown[]) {
      for (let i = 0; i < rows.length; i += 500) {
        const res = await fetch(`${url}/rest/v1/${table}`, {
          method: 'POST',
          headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(rows.slice(i, i + 500)),
        });
        if (!res.ok) throw new Error(`UPSERT ${table} → ${res.status} ${await res.text()}`);
      }
    },
  };
}

const nextVersion = (remote: RemoteVersion | undefined, hash: string) =>
  !remote ? 1 : remote.content_hash === hash ? remote.version : remote.version + 1;

const setRow = (s: QuestionSet, version: number, hash: string) => ({
  id: s.id,
  title: s.title,
  kind: s.kind,
  section: s.section,
  exam: s.exam ?? null,
  year: s.year ?? null,
  level: s.level ?? null,
  shift: s.shift ?? null,
  exam_profile_id: s.examProfileId ?? null,
  duration_min: s.durationMin ?? null,
  question_count: s.questions.length,
  version,
  content_hash: hash,
  status: s.status,
  release_at: s.releaseAt,
});

const questionRow = (q: QuestionSet['questions'][number], version: number) => ({
  id: q.id,
  set_id: q.setId,
  position: q.position,
  section: q.section,
  topic: q.topic,
  subtopic: q.subtopic ?? null,
  difficulty: q.difficulty ?? null,
  question: q.question,
  passage: q.passage ?? null,
  match: q.match ?? null,
  options: q.options,
  correct_key: q.correct,
  explanation: q.explanation ?? null,
  source: q.source ?? null,
  law_version_note: q.lawVersionNote ?? null,
  review_status: q.reviewStatus,
  version,
});

export async function uploadContent(bundle: ContentBundle, opts: { dryRun: boolean }) {
  const api = client();
  const remoteSets = new Map(
    (await api.select<RemoteVersion>('question_sets?select=id,version,content_hash')).map((r) => [r.id, r]),
  );
  const remoteCards = new Map(
    (await api.select<RemoteVersion>('concept_cards?select=id,version,content_hash')).map((r) => [r.id, r]),
  );

  const skipped: string[] = [];
  const setsToUpload: { set: QuestionSet; version: number; hash: string }[] = [];
  for (const set of bundle.sets) {
    if (set.status === 'draft') continue;
    const unreviewed = set.questions.filter((q) => q.reviewStatus !== 'reviewed');
    if (unreviewed.length) {
      skipped.push(`${set.id} (${unreviewed.length} questions not reviewed)`);
      continue;
    }
    const hash = setHash(set);
    const version = nextVersion(remoteSets.get(set.id), hash);
    if (remoteSets.get(set.id)?.content_hash !== hash) setsToUpload.push({ set, version, hash });
  }

  const cardsToUpload: { card: ConceptCard; version: number; hash: string }[] = [];
  for (const card of bundle.cards) {
    if (card.reviewStatus !== 'reviewed') {
      skipped.push(`${card.id} (card not reviewed)`);
      continue;
    }
    const hash = cardHash(card);
    const version = nextVersion(remoteCards.get(card.id), hash);
    if (remoteCards.get(card.id)?.content_hash !== hash) cardsToUpload.push({ card, version, hash });
  }

  console.log(`Sets to upload: ${setsToUpload.map((s) => `${s.set.id}@v${s.version}`).join(', ') || 'none'}`);
  console.log(
    `Cards to upload: ${cardsToUpload.map((c) => `${c.card.id}@v${c.version}`).join(', ') || 'none'}`,
  );
  if (skipped.length) console.warn(`Skipped:\n  ${skipped.join('\n  ')}`);
  if (opts.dryRun) {
    console.log('Dry run: nothing written.');
    return;
  }

  await api.upsert(
    'exam_profiles',
    bundle.profiles.map((p: ExamProfile) => ({ id: p.id, version: p.version, data: p })),
  );
  for (const { set, version, hash } of setsToUpload) {
    // Questions first, then the set row, so a set never points at missing questions.
    await api.upsert('question_sets', [{ ...setRow(set, version, hash), status: 'draft' }]);
    await api.upsert(
      'questions',
      set.questions.map((q) => questionRow(q, version)),
    );
    await api.upsert('question_sets', [setRow(set, version, hash)]);
  }
  await api.upsert(
    'concept_cards',
    cardsToUpload.map(({ card, version, hash }) => ({
      id: card.id,
      version,
      content_hash: hash,
      status: 'published',
      data: { ...card, version },
    })),
  );
  console.log('Upload complete.');
}
