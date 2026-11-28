/**
 * Turns model drafts into real content and applies the QA rules a schema can't express.
 * Every question that leaves this module has passed the app's own `QuestionSchema`.
 */
import { normalise, shuffle, stemHash } from '../lib/hash';
import {
  QuestionSchema,
  isTopicInSection,
  type LocalizedText,
  type OptionKey,
  type Passage,
  type Question,
  type SectionId,
  type TopicId,
} from '../content/shared';

import type { DraftQuestion, DraftQuestionBatch, DraftText } from './drafts';
import type { NewsContext } from './prompts';

const KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

/** Options that point at other options can't be shuffled safely. */
const POSITIONAL =
  /\b(all|none) of (the )?(above|these)\b|\b(both|neither)\b.*\b[1-4]\b|\b[1-4]\s*(and|&|,)\s*[1-4]\b|\boption\s*[1-4]\b/i;

export const AI_SOURCE = 'LawPrep original (AI-written, automatically verified)';

export function toLocalized(t: DraftText | null | undefined): LocalizedText | undefined {
  if (!t || !t.en.trim()) return undefined;
  const te = t.te?.trim();
  return te ? { en: t.en.trim(), te } : { en: t.en.trim() };
}

const withoutTelugu = (t: LocalizedText | undefined): LocalizedText | undefined => (t ? { en: t.en } : t);

export interface Candidate {
  /** Index in the draft batch (used to match verifier results). */
  index: number;
  draft: DraftQuestion;
  question: Question;
  passageRef: string | null;
  news: NewsContext | null;
  stem: string;
  shufflable: boolean;
}

export interface Rejection {
  text: string;
  reason: string;
}

export interface AssembleContext {
  section: SectionId;
  allowedTopics: readonly TopicId[];
  /** Current affairs: every question must cite one of these items. */
  news?: ReadonlyMap<string, NewsContext>;
  telugu: boolean;
}

function newsSource(n: NewsContext): string {
  const date = n.publishedAt ? new Date(n.publishedAt).toISOString().slice(0, 10) : 'recent';
  return `Based on ${n.source} (${date}): ${n.title} — ${n.url}`;
}

export function assembleQuestions(
  batch: DraftQuestionBatch,
  ctx: AssembleContext,
): { candidates: Candidate[]; rejected: Rejection[] } {
  const candidates: Candidate[] = [];
  const rejected: Rejection[] = [];
  const passages = new Map<string, Passage>();
  for (const p of batch.passages) {
    const text = toLocalized(p.text);
    if (!text || text.en.length < 250) continue;
    passages.set(p.ref, {
      id: `TMP-${p.ref.toUpperCase().replace(/[^A-Z0-9]+/g, '-')}`,
      ...(p.title ? { title: p.title } : {}),
      text: ctx.telugu ? text : { en: text.en },
    });
  }

  batch.questions.forEach((d, index) => {
    const reject = (reason: string) => rejected.push({ text: d.question.en.slice(0, 140), reason });
    const topic = d.topic.trim().toUpperCase() as TopicId;
    if (!ctx.allowedTopics.includes(topic) || !isTopicInSection(ctx.section, topic)) {
      return reject(`topic ${d.topic} not allowed here`);
    }
    if (d.options.length !== 4) return reject('needs exactly four options');
    const optionTexts = d.options.map((o) => normalise(o.en));
    if (optionTexts.some((t) => !t)) return reject('empty option');
    if (new Set(optionTexts).size !== 4) return reject('two options are the same');
    if (!d.explanation.en.trim()) return reject('missing explanation');

    let passage: Passage | undefined;
    if (d.passageRef) {
      passage = passages.get(d.passageRef);
      if (!passage) return reject(`unknown or too-short passage ${d.passageRef}`);
    }
    const hasI = Boolean(d.listI?.length);
    const hasII = Boolean(d.listII?.length);
    if (hasI !== hasII) return reject('matching question needs both lists');
    if (
      hasI &&
      (d.listI!.length < 2 || d.listI!.length > 6 || d.listII!.length < 2 || d.listII!.length > 6)
    ) {
      return reject('matching lists need 2–6 items');
    }

    let news: NewsContext | null = null;
    if (ctx.news) {
      news = (d.newsRef && ctx.news.get(d.newsRef)) || null;
      if (!news) return reject('current-affairs question without a valid news item');
    }

    const t = (x: DraftText | null) => {
      const l = toLocalized(x);
      return ctx.telugu ? l : withoutTelugu(l);
    };
    const correctIndex = Number(d.correctOption) - 1;
    const parsed = QuestionSchema.safeParse({
      id: `TMP-Q${String(index + 1).padStart(3, '0')}`,
      setId: 'TMP',
      position: index + 1,
      section: ctx.section,
      topic,
      subtopic: d.subtopic?.trim() || undefined,
      difficulty: d.difficulty,
      question: t(d.question),
      passage,
      match: hasI
        ? {
            left: d.listI!.map((x) => t(x)!).filter(Boolean),
            right: d.listII!.map((x) => t(x)!).filter(Boolean),
          }
        : undefined,
      options: d.options.map((o, i) => ({ key: KEYS[i], text: t(o) })),
      correct: KEYS[correctIndex],
      explanation: t(d.explanation),
      source: news ? newsSource(news) : AI_SOURCE,
      lawVersionNote: d.lawVersionNote?.trim() || undefined,
      reviewStatus: 'ai_verified',
    });
    if (!parsed.success) return reject(parsed.error.issues[0]?.message ?? 'schema error');

    const q = parsed.data;
    candidates.push({
      index,
      draft: d,
      question: q,
      passageRef: d.passageRef,
      news,
      stem: stemHash(q.question.en, q.passage?.text.en),
      shufflable: !d.options.some((o) => POSITIONAL.test(o.en)) && !POSITIONAL.test(d.question.en),
    });
  });
  return { candidates, rejected };
}

/** Removes Telugu from a question whose translation the checker flagged. */
export function dropTelugu(q: Question): Question {
  return {
    ...q,
    question: { en: q.question.en },
    options: q.options.map((o) => ({ ...o, text: { en: o.text.en } })),
    explanation: withoutTelugu(q.explanation),
    match: q.match
      ? { left: q.match.left.map((x) => ({ en: x.en })), right: q.match.right.map((x) => ({ en: x.en })) }
      : undefined,
  };
}

/** Shuffles options (when safe) so the answer position is balanced, remapping the key. */
export function shuffleOptions(c: Candidate, rand: () => number): Question {
  if (!c.shufflable) return c.question;
  const order = shuffle(c.question.options, rand);
  const correctText = c.question.options.find((o) => o.key === c.question.correct)!.text;
  const options = order.map((o, i) => ({ key: KEYS[i], text: o.text }));
  const correct = options.find((o) => o.text === correctText)!.key;
  return { ...c.question, options, correct };
}

/** Gives questions their final ids and positions; passage ids are scoped to the set. */
export function finalise(setId: string, items: readonly Question[], startPosition = 1): Question[] {
  const passageIds = new Map<string, string>();
  return items.map((q, i) => {
    let passage = q.passage;
    if (passage) {
      // Different batches can reuse a temporary ref ("P1"), so passages are keyed by text.
      const key = passage.text.en;
      const id = passageIds.get(key) ?? `${setId}-P${passageIds.size + 1}`;
      passageIds.set(key, id);
      passage = { ...passage, id };
    }
    const position = startPosition + i;
    return { ...q, id: `${setId}-Q${String(position).padStart(3, '0')}`, setId, position, passage };
  });
}
