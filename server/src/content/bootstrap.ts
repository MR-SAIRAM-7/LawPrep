/**
 * Makes sure the TG LAWCET exam profile exists on a fresh database, so phones that sync
 * before any content upload still get it. `npm run content:upload` keeps it up to date.
 */
import { eq } from 'drizzle-orm';

import type { Db } from '../db/client';
import { examProfiles } from '../db/schema';

import { saveExamProfile } from './repo';
import { ExamProfileSchema } from './shared';

/** Mirrors content/exam-profiles.yaml (official TG LAWCET-2026 pattern). */
export const TG_PROFILE = ExamProfileSchema.parse({
  id: 'TG_LAWCET_5Y',
  name: 'TG LAWCET (5-year LLB)',
  state: 'TG',
  level: '5Y',
  durationMin: 90,
  optionsPerQuestion: 4,
  optionLabels: 'numeric',
  negativeMarkPerWrong: 0,
  sections: [
    { id: 'GK_MA', questionCount: 30 },
    { id: 'CURRENT_AFFAIRS', questionCount: 30 },
    { id: 'LAW_APTITUDE', questionCount: 60 },
  ],
  languages: ['en', 'te', 'ur'],
  officialUrl: 'https://lawcet.tgche.ac.in',
  notes:
    'Confirmed from the TG LAWCET-2026 syllabus and instruction booklet: 120 questions, 90 minutes, no negative marking; Part C has 10 questions on legal comprehension passages; question types are multiple choice and matching items.',
  version: 2,
});

export async function ensureExamProfile(db: Db) {
  const [existing] = await db
    .select({ id: examProfiles.id })
    .from(examProfiles)
    .where(eq(examProfiles.id, TG_PROFILE.id));
  if (!existing) await saveExamProfile(db, TG_PROFILE);
}
