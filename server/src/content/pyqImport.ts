/**
 * Imports a previous-year TG LAWCET paper pasted from the admin page as CSV.
 *
 * Columns are the content sheet's (docs/CONTENT_GUIDE.md): section, topic, q_en, q_te,
 * opt_1_en … opt_4_en (+ _te), correct (1–4, from the OFFICIAL final key), expl_en/_te,
 * list1_en/list2_en for matching items. `id` and `position` are optional. Passages can be
 * given inline with passage_id + passage_en (+ passage_te, passage_title) on the first row
 * that uses them. Explanations are optional: the generator can write them afterwards.
 */
import { parse as parseCsv } from 'csv-parse/sync';
import { z } from 'zod';

import type { Db } from '../db/client';
import { badRequest } from '../lib/errors';

import { saveSet, type SaveResult } from './repo';
import {
  QuestionSchema,
  questionFromCsvRow,
  type CsvRow,
  type Passage,
  type Question,
  type QuestionSet,
} from './shared';

export const PyqImportSchema = z.object({
  csv: z.string().min(1).max(3_000_000),
  year: z.number().int().min(2008).max(2100),
  shift: z.number().int().min(1).max(9).default(1),
  title: z.string().trim().max(200).optional(),
  durationMin: z.number().int().min(10).max(240).optional(),
  /** The person importing confirms the answers come from the official final key. */
  officialKey: z.literal(true, { message: 'Confirm that the answers are from the official final key' }),
  publish: z.boolean().default(true),
  dryRun: z.boolean().default(false),
});
export type PyqImport = z.infer<typeof PyqImportSchema>;

export interface PyqImportResult {
  setId: string;
  title: string;
  questions: number;
  bySection: Record<string, number>;
  missingExplanations: number;
  dryRun: boolean;
  saved?: SaveResult;
  errors: string[];
}

class Rollback extends Error {}

export async function importPyq(db: Db, input: PyqImport): Promise<PyqImportResult> {
  const setId = `TG-${input.year}-5Y-S${input.shift}`;
  const title =
    input.title ||
    `TG LAWCET ${input.year} previous-year paper${input.shift > 1 ? ` (shift ${input.shift})` : ''}`;
  const source = `TG LAWCET ${input.year} (5-year LL.B.)${input.shift > 1 ? `, shift ${input.shift}` : ''}, official final key`;

  let rows: CsvRow[];
  try {
    rows = parseCsv(input.csv, { columns: true, skip_empty_lines: true, bom: true, trim: false }) as CsvRow[];
  } catch (e) {
    throw badRequest(`Could not read the CSV: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!rows.length) throw badRequest('The CSV has no question rows');
  if (rows.length > 200) throw badRequest('A paper has at most 200 questions');

  const passages = new Map<string, Passage>();
  for (const r of rows) {
    const id = r.passage_id?.trim();
    const en = r.passage_en?.trim();
    if (id && en && !passages.has(id)) {
      const te = r.passage_te?.trim();
      passages.set(id, {
        id: `${setId}-${id.toUpperCase().replace(/[^A-Z0-9]+/g, '-')}`,
        ...(r.passage_title?.trim() ? { title: r.passage_title.trim() } : {}),
        text: te ? { en, te } : { en },
      });
    }
  }

  const errors: string[] = [];
  const questions: Question[] = [];
  const positions = new Set<number>();
  rows.forEach((r, i) => {
    const line = i + 2;
    const raw = questionFromCsvRow(r);
    const position = Number.isInteger(raw.position) && raw.position > 0 ? raw.position : i + 1;
    if (positions.has(position)) errors.push(`Row ${line}: position ${position} is used twice`);
    positions.add(position);
    const passage = raw.passageId ? passages.get(raw.passageId) : undefined;
    if (raw.passageId && !passage)
      errors.push(`Row ${line}: passage ${raw.passageId} has no passage_en text`);
    const { passageId: _p, author: _a, reviewer: _r, ...fields } = raw;
    const parsed = QuestionSchema.safeParse({
      ...fields,
      id: raw.id || `${setId}-Q${String(position).padStart(3, '0')}`,
      setId,
      position,
      passage,
      source: raw.source || source,
      reviewStatus: 'reviewed',
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues.slice(0, 3)) {
        errors.push(`Row ${line}: ${issue.path.join('.') || 'row'} — ${issue.message}`);
      }
      return;
    }
    if (parsed.data.options.length !== 4) errors.push(`Row ${line}: TG LAWCET questions have four options`);
    questions.push(parsed.data);
  });

  const bySection: Record<string, number> = {};
  for (const q of questions) bySection[q.section] = (bySection[q.section] ?? 0) + 1;
  const result: PyqImportResult = {
    setId,
    title,
    questions: questions.length,
    bySection,
    missingExplanations: questions.filter((q) => !q.explanation).length,
    dryRun: input.dryRun,
    errors,
  };
  if (errors.length) return result;

  const set: QuestionSet = {
    id: setId,
    title,
    kind: 'pyq_paper',
    section: null,
    exam: 'TG_LAWCET',
    year: input.year,
    level: '5Y',
    shift: input.shift,
    examProfileId: 'TG_LAWCET_5Y',
    durationMin: input.durationMin,
    releaseAt: new Date().toISOString(),
    status: input.publish ? 'published' : 'draft',
    version: 1,
    questions: questions.sort((a, b) => a.position - b.position),
  };
  try {
    await db.transaction(async (tx) => {
      result.saved = await saveSet(tx, set, { origin: 'authored' });
      if (input.dryRun) throw new Rollback();
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
  return result;
}
