/**
 * Maps one row of the question sheet (CSV columns documented in docs/CONTENT_GUIDE.md) to a
 * raw question object. Shared by the content tools and the backend's PYQ import, so a
 * paper parses the same way wherever it is uploaded. Validation happens afterwards with
 * `QuestionSchema`.
 */
import { keyFromAnswer } from './schema';

export type CsvRow = Record<string, string | undefined>;

type Localized = { en: string; te?: string };

const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const opt = (v: unknown) => s(v) || undefined;

export function csvText(en: unknown, te: unknown): Localized | undefined {
  if (!s(en)) return undefined;
  const t = opt(te);
  return t ? { en: s(en), te: t } : { en: s(en) };
}

/** "a | b | c" (+ optional Telugu "x | y | z") → localized list items. */
export function csvList(en: unknown, te: unknown): Localized[] {
  const enItems = s(en)
    .split('|')
    .map((x) => x.trim())
    .filter(Boolean);
  const teItems = s(te)
    .split('|')
    .map((x) => x.trim());
  return enItems.map((item, i) => (teItems[i] ? { en: item, te: teItems[i] } : { en: item }));
}

export interface RawQuestionRow {
  id: string;
  setId: string;
  position: number;
  section: string;
  topic: string;
  subtopic?: string;
  difficulty?: string;
  question: Localized;
  passageId?: string;
  match?: { left: Localized[]; right: Localized[] };
  options: { key: string; text: Localized }[];
  correct: string;
  explanation?: Localized;
  source?: string;
  lawVersionNote?: string;
  reviewStatus: string;
  author?: string;
  reviewer?: string;
}

export function questionFromCsvRow(r: CsvRow): RawQuestionRow {
  // Option columns can be named opt_1_en … opt_4_en (as in the exam) or opt_a_en … opt_d_en.
  const options = ['a', 'b', 'c', 'd', 'e']
    .map((k, i) => ({
      key: k.toUpperCase(),
      text: csvText(r[`opt_${i + 1}_en`] ?? r[`opt_${k}_en`], r[`opt_${i + 1}_te`] ?? r[`opt_${k}_te`]),
    }))
    .filter((o): o is { key: string; text: Localized } => Boolean(o.text));
  const left = csvList(r.list1_en, r.list1_te);
  const right = csvList(r.list2_en, r.list2_te);
  return {
    id: s(r.id),
    setId: s(r.set_id),
    position: Number(s(r.position)),
    section: s(r.section),
    topic: s(r.topic).toUpperCase(),
    subtopic: opt(r.subtopic),
    difficulty: opt(r.difficulty),
    question: csvText(r.q_en, r.q_te) ?? { en: '' },
    passageId: opt(r.passage_id),
    match: left.length || right.length ? { left, right } : undefined,
    options,
    // Official keys use 1–4; letters are accepted too.
    correct: keyFromAnswer(s(r.correct)),
    explanation: csvText(r.expl_en, r.expl_te),
    source: opt(r.source),
    lawVersionNote: opt(r.law_version_note),
    reviewStatus: s(r.review_status) || 'draft',
    author: opt(r.author),
    reviewer: opt(r.reviewer),
  };
}
