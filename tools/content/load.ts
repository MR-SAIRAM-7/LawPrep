/**
 * Reads authoring sources and turns them into schema-shaped objects:
 * - content/exam-profiles.yaml
 * - content/sets.csv            (one row per set)
 * - content/questions/*.csv     (Google Sheet exports, one row per question)
 * - content/passages.yaml       (legal comprehension passages, referenced by passage_id)
 * - content/cards/**\/*.yaml     (one concept card per file)
 */
import fs from 'node:fs';
import path from 'node:path';

import { parse as parseCsv } from 'csv-parse/sync';
import YAML from 'yaml';

import { keyFromAnswer } from '../../src/domain/content/schema';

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
type Localized = { en: string; te?: string };
const text = (en: unknown, te: unknown): Localized | undefined => {
  if (!s(en)) return undefined;
  const t = opt(te);
  return t ? { en: s(en), te: t } : { en: s(en) };
};

/** "a | b | c" (+ optional Telugu "x | y | z") → localized list items. */
function list(en: unknown, te: unknown): Localized[] {
  const enItems = s(en).split('|').map((x) => x.trim()).filter(Boolean);
  const teItems = s(te).split('|').map((x) => x.trim());
  return enItems.map((item, i) => (teItems[i] ? { en: item, te: teItems[i] } : { en: item }));
}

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
    readCsv(file).map((r, i) => {
      // Option columns can be named opt_1_en … opt_4_en (as in the exam) or opt_a_en … opt_d_en.
      const options = ['a', 'b', 'c', 'd', 'e']
        .map((k, i) => ({
          key: k.toUpperCase(),
          text: text(r[`opt_${i + 1}_en`] ?? r[`opt_${k}_en`], r[`opt_${i + 1}_te`] ?? r[`opt_${k}_te`]),
        }))
        .filter((o): o is { key: string; text: { en: string; te?: string } } => Boolean(o.text));
      const left = list(r.list1_en, r.list1_te);
      const right = list(r.list2_en, r.list2_te);
      return {
        where: `${rel(file)}:${i + 2}`,
        value: {
          id: s(r.id),
          setId: s(r.set_id),
          position: Number(s(r.position)),
          section: s(r.section),
          topic: s(r.topic),
          subtopic: opt(r.subtopic),
          difficulty: opt(r.difficulty),
          question: text(r.q_en, r.q_te) ?? { en: '' },
          passageId: opt(r.passage_id),
          match: left.length || right.length ? { left, right } : undefined,
          options,
          // Official keys use 1–4; letters are accepted too.
          correct: keyFromAnswer(s(r.correct)),
          explanation: text(r.expl_en, r.expl_te),
          source: opt(r.source),
          lawVersionNote: opt(r.law_version_note),
          reviewStatus: s(r.review_status) || 'draft',
          author: opt(r.author),
          reviewer: opt(r.reviewer),
        },
      };
    }),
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
