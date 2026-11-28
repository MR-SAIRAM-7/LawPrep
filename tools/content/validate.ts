/**
 * Validation = the shared Zod schema + content QA rules that a schema cannot express.
 * Errors block build and upload; warnings are printed (and block with --strict).
 */
import {
  ConceptCardSchema,
  ExamProfileSchema,
  PassageSchema,
  QuestionSchema,
  QuestionSetSchema,
  StudyMaterialSchema,
  type ConceptCard,
  type ExamProfile,
  type Passage,
  type Question,
  type QuestionSet,
  type StudyMaterial,
} from '../../src/domain/content/schema';
import { configureTaxonomy, SECTIONS_REQUIRING_EXPLANATION } from '../../src/domain/content/taxonomy';

import { loadCards, loadExamProfiles, loadMaterials, loadPassages, loadQuestions, loadSets } from './load';

export interface Issue {
  level: 'error' | 'warning';
  where: string;
  message: string;
}

export interface ContentBundle {
  profiles: ExamProfile[];
  sets: QuestionSet[];
  cards: ConceptCard[];
  materials: StudyMaterial[];
  bundleSetIds: Set<string>;
  issues: Issue[];
}

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

function zodIssues(where: string, error: { issues: { path: PropertyKey[]; message: string }[] }): Issue[] {
  return error.issues.map((i) => ({
    level: 'error' as const,
    where,
    message: `${i.path.length ? `${i.path.map(String).join('.')}: ` : ''}${i.message}`,
  }));
}

export function validateContent(): ContentBundle {
  const issues: Issue[] = [];
  const error = (where: string, message: string) => issues.push({ level: 'error', where, message });
  const warn = (where: string, message: string) => issues.push({ level: 'warning', where, message });

  // ── Exam profiles ──
  const profiles: ExamProfile[] = [];
  for (const { value, where } of loadExamProfiles()) {
    const r = ExamProfileSchema.safeParse(value);
    if (r.success) profiles.push(r.data);
    else issues.push(...zodIssues(where, r.error));
  }
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  // Topic tags are data: validate content against the TG LAWCET profile's topic list.
  configureTaxonomy(profileById.get('TG_LAWCET_5Y')?.sections ?? profiles[0]?.sections, { strict: true });

  // ── Passages ──
  const passages = new Map<string, Passage>();
  for (const { value, where } of loadPassages()) {
    const r = PassageSchema.safeParse(value);
    if (!r.success) {
      issues.push(...zodIssues(where, r.error));
      continue;
    }
    if (passages.has(r.data.id)) error(where, `Duplicate passage id ${r.data.id}`);
    if (!r.data.text.te) warn(where, 'Telugu passage text missing');
    passages.set(r.data.id, r.data);
  }
  const usedPassages = new Set<string>();

  // ── Questions ──
  const questionsBySet = new Map<string, { q: Question; where: string }[]>();
  const seenIds = new Map<string, string>();
  const seenText = new Map<string, string>();
  const rawQuestions = loadQuestions();

  for (const { value: raw, where } of rawQuestions) {
    if (seenIds.has(raw.id)) error(where, `Duplicate question id ${raw.id} (also at ${seenIds.get(raw.id)})`);
    seenIds.set(raw.id, where);

    const { passageId, ...fields } = raw;
    const passage = passageId ? passages.get(passageId) : undefined;
    if (passageId && !passage) error(where, `Unknown passage ${passageId} (add it to content/passages.yaml)`);
    if (passageId) usedPassages.add(passageId);

    const r = QuestionSchema.safeParse({ ...fields, passage });
    if (!r.success) {
      issues.push(...zodIssues(`${where} (${raw.id || 'no id'})`, r.error));
      continue;
    }
    const q = r.data;
    const tag = `${where} (${q.id})`;

    const key = normalise(q.question.en);
    if (seenText.has(key)) warn(tag, `Same question text as ${seenText.get(key)}`);
    seenText.set(key, tag);

    if (SECTIONS_REQUIRING_EXPLANATION.includes(q.section) && !q.explanation) {
      error(tag, 'Law questions need an explanation citing the Article, section or case');
    }
    if (q.options.some((o) => o.text.en.trim() === '')) error(tag, 'Empty option text');
    const optionTexts = q.options.map((o) => normalise(o.text.en));
    if (new Set(optionTexts).size !== optionTexts.length) error(tag, 'Two options have the same text');
    if (!q.question.te) warn(tag, 'Telugu question text missing');
    if (q.match && q.match.left.length !== q.match.right.length) {
      warn(tag, `List I has ${q.match.left.length} items but List II has ${q.match.right.length}`);
    }
    if (q.reviewStatus === 'ai_verified') {
      error(tag, 'ai_verified is reserved for content written by the backend generator');
    }
    if (q.reviewStatus === 'reviewed' && !raw.reviewer)
      error(tag, 'Marked reviewed but no reviewer recorded');
    if (raw.reviewer && raw.author && raw.reviewer === raw.author) {
      error(tag, 'Reviewer must be someone other than the author');
    }

    const list = questionsBySet.get(q.setId) ?? [];
    list.push({ q, where: tag });
    questionsBySet.set(q.setId, list);
  }

  // ── Sets ──
  const sets: QuestionSet[] = [];
  const bundleSetIds = new Set<string>();
  const setIds = new Set<string>();

  for (const { value: raw, where } of loadSets()) {
    if (setIds.has(raw.id)) error(where, `Duplicate set id ${raw.id}`);
    setIds.add(raw.id);
    const members = (questionsBySet.get(raw.id) ?? []).sort((a, b) => a.q.position - b.q.position);
    if (members.length === 0) warn(where, `Set ${raw.id} has no questions`);

    const positions = members.map((m) => m.q.position);
    if (new Set(positions).size !== positions.length) error(where, `Set ${raw.id} has duplicate positions`);

    const { bundle, ...setFields } = raw;
    const r = QuestionSetSchema.safeParse({ ...setFields, questions: members.map((m) => m.q) });
    if (!r.success) {
      issues.push(...zodIssues(`${where} (${raw.id})`, r.error));
      continue;
    }
    const set = r.data;

    const profile = set.examProfileId ? profileById.get(set.examProfileId) : undefined;
    if (set.examProfileId && !profile) error(where, `Unknown exam profile ${set.examProfileId}`);
    if (profile) {
      for (const m of members) {
        if (m.q.options.length !== profile.optionsPerQuestion) {
          warn(
            m.where,
            `Has ${m.q.options.length} options; ${profile.id} expects ${profile.optionsPerQuestion}`,
          );
        }
      }
    }
    if (set.section) {
      for (const m of members)
        if (m.q.section !== set.section) error(m.where, `Section differs from set ${set.id}`);
    }

    // Answer-position balance for original (non-PYQ) sets.
    if (set.kind !== 'pyq_paper' && members.length >= 12) {
      const counts = new Map<string, number>();
      for (const m of members) counts.set(m.q.correct, (counts.get(m.q.correct) ?? 0) + 1);
      for (const [k, n] of counts) {
        if (n / members.length > 0.4)
          warn(where, `Answer ${k} is correct in ${n}/${members.length} questions`);
      }
    }

    sets.push(set);
    if (bundle) bundleSetIds.add(set.id);
  }

  for (const [setId, members] of questionsBySet) {
    if (!setIds.has(setId)) for (const m of members) error(m.where, `Set ${setId} is not listed in sets.csv`);
  }
  for (const id of passages.keys()) {
    if (!usedPassages.has(id)) warn('content/passages.yaml', `Passage ${id} is not used by any question`);
  }

  // ── Cards ──
  const cards: ConceptCard[] = [];
  const cardIds = new Set<string>();
  for (const { value, where } of loadCards()) {
    const r = ConceptCardSchema.safeParse(value);
    if (!r.success) {
      issues.push(...zodIssues(where, r.error));
      continue;
    }
    const card = r.data;
    if (cardIds.has(card.id)) error(where, `Duplicate card id ${card.id}`);
    cardIds.add(card.id);
    for (const id of [...card.questionIds, ...card.quickCheckIds]) {
      if (!seenIds.has(id)) error(where, `Links to unknown question ${id}`);
    }
    if (!card.title.te) warn(where, 'Telugu title missing');
    if (card.reviewStatus === 'reviewed' && !(value as { reviewer?: string }).reviewer) {
      error(where, 'Marked reviewed but no reviewer recorded');
    }
    if (card.reviewStatus === 'ai_verified') {
      error(where, 'ai_verified is reserved for content written by the backend generator');
    }
    cards.push(card);
  }

  // ── Study materials ──
  const materials: StudyMaterial[] = [];
  const materialIds = new Set<string>();
  for (const { value, where } of loadMaterials()) {
    const r = StudyMaterialSchema.safeParse(value);
    if (!r.success) {
      issues.push(...zodIssues(where, r.error));
      continue;
    }
    const material = r.data;
    if (materialIds.has(material.id)) error(where, `Duplicate material id ${material.id}`);
    materialIds.add(material.id);
    for (const id of material.questionIds) {
      if (!seenIds.has(id)) error(where, `Links to unknown question ${id}`);
    }
    for (const id of material.cardIds) {
      if (!cardIds.has(id)) error(where, `Links to unknown card ${id}`);
    }
    if (!material.title.te) warn(where, 'Telugu title missing');
    if (material.reviewStatus === 'reviewed' && !(value as { reviewer?: string }).reviewer) {
      error(where, 'Marked reviewed but no reviewer recorded');
    }
    if (material.reviewStatus === 'ai_verified') {
      error(where, 'ai_verified is reserved for content written by the backend generator');
    }
    materials.push(material);
  }

  return { profiles, sets, cards, materials, bundleSetIds, issues };
}

/** Prints issues. Repeated warnings are summarised unless `verbose` is set. */
export function printIssues(issues: readonly Issue[], verbose = false) {
  const errors = issues.filter((i) => i.level === 'error');
  const warnings = issues.filter((i) => i.level === 'warning');
  for (const i of errors) console.error(`  ✗ ${i.where}: ${i.message}`);

  const byMessage = new Map<string, Issue[]>();
  for (const w of warnings) byMessage.set(w.message, [...(byMessage.get(w.message) ?? []), w]);
  for (const [message, list] of byMessage) {
    if (verbose || list.length <= 3) for (const w of list) console.warn(`  ! ${w.where}: ${message}`);
    else
      console.warn(`  ! ${message}: ${list.length} items (first: ${list[0].where}; use --verbose for all)`);
  }
  return { errors: errors.length, warnings: warnings.length };
}
