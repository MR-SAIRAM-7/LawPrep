/**
 * Seeds the exam profile on a fresh database from the repository's content/exam-profiles.yaml
 * (the same file the app's starter pack is built from), so the server and the app start from
 * identical data. After that, the admin page (Exam blueprint) and `npm run content:upload`
 * edit it; a newer `version` in the YAML is applied on the next start.
 */
import fs from 'node:fs';
import path from 'node:path';

import { eq } from 'drizzle-orm';
import YAML from 'yaml';

import type { Db } from '../db/client';
import { examProfiles } from '../db/schema';

import { saveExamProfile } from './repo';
import { configureTaxonomy, ExamProfileSchema, type ExamProfile } from './shared';

export const DEFAULT_PROFILE_ID = 'TG_LAWCET_5Y';

function profilesFile(): string | null {
  const candidates = [
    path.resolve(__dirname, '..', '..', 'content', 'exam-profiles.yaml'), // dist/ → repo root
    path.resolve(__dirname, '..', '..', '..', 'content', 'exam-profiles.yaml'), // src/content/ → repo root
    path.resolve(process.cwd(), '..', 'content', 'exam-profiles.yaml'),
  ];
  return candidates.find((f) => fs.existsSync(f)) ?? null;
}

export function loadRepoProfiles(): ExamProfile[] {
  const file = profilesFile();
  if (!file) return [];
  const list = YAML.parse(fs.readFileSync(file, 'utf8')) as unknown[];
  return (Array.isArray(list) ? list : []).flatMap((p) => {
    const r = ExamProfileSchema.safeParse(p);
    return r.success ? [r.data] : [];
  });
}

/** Inserts profiles that are missing and applies newer versions from the repository. */
export async function ensureExamProfiles(db: Db, log?: { warn: (m: string) => void }) {
  const profiles = loadRepoProfiles();
  if (!profiles.length) {
    log?.warn(
      'content/exam-profiles.yaml not found: create the exam profile on the admin page (Exam blueprint).',
    );
    return;
  }
  for (const p of profiles) {
    const [existing] = await db
      .select({ version: examProfiles.version })
      .from(examProfiles)
      .where(eq(examProfiles.id, p.id));
    if (!existing || existing.version < p.version) await saveExamProfile(db, p);
  }
}

/** The exam profile generation follows (the TG LAWCET one, or the first available). */
export async function getExamProfile(db: Db, id = DEFAULT_PROFILE_ID): Promise<ExamProfile | null> {
  const rows = await db
    .select({ id: examProfiles.id, data: examProfiles.data, version: examProfiles.version })
    .from(examProfiles);
  const row = rows.find((r) => r.id === id) ?? rows[0];
  if (!row) return null;
  const parsed = ExamProfileSchema.safeParse({ ...row.data, version: row.version });
  return parsed.success ? parsed.data : null;
}

/** Makes the server validate topics against the profile (strict: unknown tags are rejected). */
export async function refreshTaxonomy(db: Db): Promise<ExamProfile | null> {
  const profile = await getExamProfile(db);
  configureTaxonomy(profile?.sections ?? null, { strict: true });
  return profile;
}
