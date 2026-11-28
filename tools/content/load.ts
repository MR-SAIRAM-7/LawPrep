/**
 * Reads authoring sources and turns them into schema-shaped objects:
 * - content/exam-profiles.yaml
 * - content/sets.csv            (one row per set)
 * - content/questions/*.csv     (Google Sheet exports, one row per question)
 * - content/passages.yaml       (legal comprehension passages, referenced by passage_id)
 * - content/cards/**\/*.yaml     (one concept card per file)
 * - content/materials/**\/*.yaml (one study material per file)
 */
import fs from 'node:fs';
import path from 'node:path';

import { parse as parseCsv } from 'csv-parse/sync';
import YAML from 'yaml';

import { questionFromCsvRow } from '../../src/domain/content/csvRow';

import { paths, rel } from './paths';

export interface Located<T> {
  value: T;
  /** e.g. "content/questions/law.csv:12" */
  where: string;
}

export interface RawSet {
  id: string;
  title: string;
  kind: string;
  section: string | null;
  exam?: string;
  year?: number;
  level?: string;
  shift?: number;
  examProfileId?: string;
  durationMin?: number;
  releaseAt: string;
  status: string;
  bundle: boolean;
}

export interface RawQuestion {
  id: string;
  setId: string;
  position: number;
  section: string;
  topic: string;
  subtopic?: string;
  difficulty?: string;
  question: { en: string; te?: string };
  /** Resolved against content/passages.yaml by the validator. */
  passageId?: string;
  match?: { left: { en: string; te?: string }[]; right: { en: string; te?: string }[] };
  options: { key: string; text: { en: string; te?: string } }[];
  correct: string;
  explanation?: { en: string; te?: string };
  source?: string;
  lawVersionNote?: string;
  reviewStatus: string;
  author?: string;
  reviewer?: string;
}

const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const opt = (v: unknown) => s(v) || undefined;
const num = (v: unknown) => (s(v) === '' ? undefined : Number(s(v)));
function readCsv(file: string): Record<string, string>[] {
  return parseCsv(fs.readFileSync(file, 'utf8'), {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    trim: false,
  }) as Record<string, string>[];
}

function walk(dir: string, ext: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => {
      const full = path.join(dir, e.name);
      return e.isDirectory() ? walk(full, ext) : e.name.endsWith(ext) ? [full] : [];
    })
    .sort();
}

export function loadExamProfiles(): Located<unknown>[] {
  const list = YAML.parse(fs.readFileSync(paths.examProfiles, 'utf8')) as unknown[];
  return list.map((value, i) => ({ value, where: `${rel(paths.examProfiles)}[${i}]` }));
}

export function loadSets(): Located<RawSet>[] {
  return readCsv(paths.sets).map((r, i) => ({
    where: `${rel(paths.sets)}:${i + 2}`,
    value: {
      id: s(r.id),
      title: s(r.title),
      kind: s(r.kind),
      section: opt(r.section) ?? null,
      exam: opt(r.exam),
      year: num(r.year),
      level: opt(r.level),
      shift: num(r.shift),
      examProfileId: opt(r.exam_profile_id),
      durationMin: num(r.duration_min),
      releaseAt: s(r.release_at),
      status: s(r.status) || 'draft',
      bundle: ['yes', 'true', '1'].includes(s(r.bundle).toLowerCase()),
    },
  }));
}

export function loadQuestions(): Located<RawQuestion>[] {
  return walk(paths.questionsDir, '.csv').flatMap((file) =>
    readCsv(file).map((r, i) => ({ where: `${rel(file)}:${i + 2}`, value: questionFromCsvRow(r) })),
  );
}

export function loadPassages(): Located<unknown>[] {
  if (!fs.existsSync(paths.passages)) return [];
  const items = (YAML.parse(fs.readFileSync(paths.passages, 'utf8')) as unknown[] | null) ?? [];
  return items.map((value, i) => ({ value, where: `${rel(paths.passages)}[${i}]` }));
}

export function loadCards(): Located<Record<string, unknown>>[] {
  return walk(paths.cardsDir, '.yaml').map((file) => ({
    where: rel(file),
    value: YAML.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>,
  }));
}

export function loadMaterials(): Located<Record<string, unknown>>[] {
  return walk(paths.materialsDir, '.yaml').map((file) => ({
    where: rel(file),
    value: YAML.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>,
  }));
}
