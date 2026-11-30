/**
 * Runs plan tasks: practice sets, the weekly TG LAWCET model paper, concept cards and
 * study notes. Each question goes through:
 *
 *   draft (writer model) → QA rules + shared schema → duplicate check →
 *   independent blind answer check (verifier model) → option shuffle → save
 *
 * Anything that fails a step is dropped and logged. Shortfalls are re-drafted once.
 * Cards and notes are reviewed for accuracy before they are kept.
 */
import type { GenerationSettings } from '../settings';
import {
  cardIdsForTopic,
  countMocks,
  existingStemHashes,
  existingTitleHashes,
  getSet,
  nextSequence,
  pyqExamples,
  pyqTopicCounts,
  questionIdsForTopic,
  recentStems,
  recentTitles,
  saveCard,
  saveMaterial,
  saveSet,
  titleHash,
} from '../content/repo';
import {
  ConceptCardSchema,
  StudyMaterialSchema,
  topicLabel,
  topicsOf,
  type ExamProfile,
  type ConceptCard,
  type Question,
  type QuestionSet,
  type SectionId,
  type StudyMaterial,
  type TopicId,
} from '../content/shared';
import type { Db } from '../db/client';
import type { PublishStatus } from '../db/schema';
import { seeded } from '../lib/hash';
import { compactDay, displayDay, type DayKey } from '../lib/time';

import {
  assembleQuestions,
  dropTelugu,
  finalise,
  shuffleOptions,
  toLocalized,
  type Candidate,
} from './assemble';
import { allocate, paperPattern, topicWeights } from './blueprint';
import {
  DocReviewSchema,
  DraftCardSchema,
  DraftMaterialSchema,
  DraftQuestionBatchSchema,
  ExplanationBatchSchema,
  SOFT_ISSUES,
  VerificationSchema,
  type DraftText,
} from './drafts';
import { LlmError, toStructuredSchema, type LlmProvider, type LlmRequest } from './llm/types';
import { markNewsUsed, recentNews } from './news';
import type { Task } from './planner';
import {
  cardPrompt,
  explainPrompt,
  materialPrompt,
  questionPrompt,
  reviewerSystemPrompt,
  reviewPrompt,
  verifierSystemPrompt,
  verifyPrompt,
  writerSystemPrompt,
  type ExplainItem,
  type NewsContext,
  type PromptContext,
  type QuestionTask,
  type VerifyItem,
} from './prompts';

const SCHEMAS = {
  questions: toStructuredSchema(DraftQuestionBatchSchema),
  verify: toStructuredSchema(VerificationSchema),
  card: toStructuredSchema(DraftCardSchema),
  material: toStructuredSchema(DraftMaterialSchema),
  review: toStructuredSchema(DocReviewSchema),
  explain: toStructuredSchema(ExplanationBatchSchema),
};

export interface GenLogger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export interface TaskOutcome {
  kind: 'set' | 'mock' | 'card' | 'material' | 'explain';
  saved: { id: string; type: 'set' | 'card' | 'material'; status: PublishStatus; questions: number }[];
  rejected: number;
}

export interface GeneratorDeps {
  db: Db;
  /** Admin-page settings for this run (content options). */
  settings: Pick<GenerationSettings, 'content'>;
  /** The exam profile: paper pattern, topics, facts for the prompts. */
  profile: ExamProfile;
  /** Writes content (may be a chain of providers with fallback). */
  writer: LlmProvider;
  /** Answers and reviews independently (ideally a different provider). */
  checker: LlmProvider;
  log: GenLogger;
  runId: string | null;
  day: DayKey;
  now?: () => Date;
}

interface QuestionSpec {
  section: SectionId;
  topics: TopicId[];
  count: number;
  passageQuestions: number;
  matchingQuestions: number;
  news?: NewsContext[];
  focus?: string;
  label: string;
}

/** Splits `count` questions into calls of at most `perCall` (0 = one call): 18 by 5 → 5, 5, 5, 3. */
export function splitBatch(count: number, perCall: number): number[] {
  if (perCall <= 0 || count <= perCall) return [count];
  const parts: number[] = [];
  for (let left = count; left > 0; left -= perCall) parts.push(Math.min(perCall, left));
  return parts;
}

const SECTION_CODE: Record<SectionId, string> = { LAW_APTITUDE: 'LAW', GK_MA: 'GKMA', CURRENT_AFFAIRS: 'CA' };
const pad2 = (n: number) => String(n).padStart(2, '0');
const bilingual = (t: { en: string; te?: string }) => (t.te ? `${t.en}\n[Telugu] ${t.te}` : t.en);

export interface ModelUsage {
  calls: number;
  inputTokens: number;
  outputTokens: number;
}

export class ContentGenerator {
  readonly usage = { inputTokens: 0, outputTokens: 0 };
  /** Calls and tokens per `provider:model`, shown on the run page. */
  readonly byModel: Record<string, ModelUsage> = {};
  private readonly status: PublishStatus;
  private pyqCounts: Map<string, number> | null = null;
  private readonly prompt: PromptContext;
  private readonly telugu: boolean;

  constructor(private readonly deps: GeneratorDeps) {
    const c = deps.settings.content;
    this.status = c.autoPublish ? 'published' : 'draft';
    this.telugu = c.telugu;
    this.prompt = { profile: deps.profile, telugu: c.telugu, guidance: c.guidance };
  }

  private now() {
    return this.deps.now?.() ?? new Date();
  }

  /** Most questions per model call (0 = no limit), from the admin-page settings. */
  private get questionsPerCall() {
    return this.deps.settings.content.questionsPerCall;
  }

  private async call<T>(
    role: 'writer' | 'checker',
    req: LlmRequest,
    parse: (json: unknown) => T,
  ): Promise<T> {
    const res = await this.deps[role].complete(req);
    this.usage.inputTokens += res.inputTokens;
    this.usage.outputTokens += res.outputTokens;
    const u = (this.byModel[res.model] ??= { calls: 0, inputTokens: 0, outputTokens: 0 });
    u.calls += 1;
    u.inputTokens += res.inputTokens;
    u.outputTokens += res.outputTokens;
    for (const note of res.notes ?? []) this.deps.log.warn(`Model fallback (${req.purpose}): ${note}`);
    try {
      return parse(res.json);
    } catch (e) {
      throw new LlmError(
        `The ${req.purpose} response did not match the expected shape: ${String(e).slice(0, 200)}`,
      );
    }
  }

  async run(task: Task): Promise<TaskOutcome> {
    switch (task.type) {
      case 'set':
        return this.runSet(task);
      case 'mock':
        return this.runMock(task.slot);
      case 'card':
        return this.runCard(task.slot, task.section, task.topic);
      case 'material':
        return this.runMaterial(task.slot, task.section, task.topic);
      case 'explain':
        return this.runExplain(task.setId);
    }
  }

  // ───────────────────────────── Questions ─────────────────────────────

  /** Drafts, checks and verifies questions until `count` pass (one re-draft for shortfalls). */
  private async verifiedQuestions(spec: QuestionSpec): Promise<{ kept: Candidate[]; rejected: number }> {
    const { db, log } = this.deps;
    const kept: Candidate[] = [];
    const seenStems = new Set<string>();
    let rejected = 0;
    const avoid = await recentStems(db, spec.topics, 40);
    const styleExamples = await pyqExamples(db, spec.topics, 6);
    const newsById = spec.news ? new Map(spec.news.map((n) => [n.id, n])) : undefined;

    for (let attempt = 0; attempt < 2 && kept.length < spec.count; attempt++) {
      const need = spec.count - kept.length;
      const keptPassage = kept.filter((c) => c.passageRef).length;
      const passageNeed = Math.max(0, spec.passageQuestions - keptPassage);
      const ask = attempt === 0 ? need + Math.min(3, Math.ceil(need * 0.2)) : need + 1;
      // Drafted in parts of at most "questions per model call", passage questions first so a
      // passage and its questions share a call. Later parts (the spares) run only while short.
      const parts = splitBatch(ask, this.questionsPerCall);
      let passageLeft = Math.min(passageNeed, ask);
      let matchingLeft = attempt === 0 ? spec.matchingQuestions : 0;
      const draftedEarlier: string[] = [];

      for (const [part, size] of parts.entries()) {
        if (part > 0 && kept.length >= spec.count) break;
        const passageQuestions = Math.min(passageLeft, size);
        const matchingQuestions = Math.min(matchingLeft, size - passageQuestions);
        passageLeft -= passageQuestions;
        matchingLeft -= matchingQuestions;
        const task: QuestionTask = {
          section: spec.section,
          topics: spec.topics,
          count: size,
          passageQuestions,
          matchingQuestions,
          avoid: [...avoid, ...kept.map((c) => c.question.question.en), ...draftedEarlier],
          news: spec.news,
          focus: spec.focus,
          styleExamples,
        };

        const batch = await this.call(
          'writer',
          {
            purpose: 'questions',
            system: writerSystemPrompt(this.prompt),
            prompt: questionPrompt(task),
            schema: SCHEMAS.questions,
            mockInput: { ...task, telugu: this.telugu },
          },
          (json) => DraftQuestionBatchSchema.parse(json),
        );

        const { candidates, rejected: invalid } = assembleQuestions(batch, {
          section: spec.section,
          allowedTopics: spec.topics,
          news: newsById,
          telugu: this.telugu,
        });
        for (const r of invalid) log.warn(`${spec.label}: dropped "${r.text}" (${r.reason})`);
        rejected += invalid.length;
        draftedEarlier.push(...candidates.map((c) => c.question.question.en));

        const existing = await existingStemHashes(
          db,
          candidates.map((c) => c.stem),
        );
        const fresh = candidates.filter((c) => {
          const dup = existing.has(c.stem) || seenStems.has(c.stem);
          if (dup) log.warn(`${spec.label}: dropped duplicate "${c.question.question.en.slice(0, 100)}"`);
          seenStems.add(c.stem);
          return !dup;
        });
        rejected += candidates.length - fresh.length;

        const passed = await this.verify(fresh, spec.label);
        rejected += fresh.length - passed.length;
        kept.push(...passed);
        const where =
          parts.length > 1
            ? `attempt ${attempt + 1}, part ${part + 1}/${parts.length}`
            : `attempt ${attempt + 1}`;
        log.info(
          `${spec.label}: ${passed.length}/${batch.questions.length} drafted questions passed (${where})`,
        );
      }
    }

    // Keep up to the passage target first (whole passages stay together), then fill.
    const passageItems = kept.filter((c) => c.passageRef).slice(0, spec.passageQuestions);
    const others = kept.filter((c) => !c.passageRef).slice(0, spec.count - passageItems.length);
    return { kept: [...others, ...passageItems], rejected };
  }

  /** Independent check: the verifier answers each question without seeing the key. */
  private async verify(candidates: Candidate[], label: string): Promise<Candidate[]> {
    const { log } = this.deps;
    const passed: Candidate[] = [];
    const size = Math.min(20, this.questionsPerCall || 20);
    for (let i = 0; i < candidates.length; i += size) {
      const chunk = candidates.slice(i, i + size);
      const items: VerifyItem[] = chunk.map((c, j) => ({
        index: j,
        passage: c.question.passage ? bilingual(c.question.passage.text) : null,
        question: bilingual(c.question.question),
        listI: c.question.match?.left.map(bilingual) ?? null,
        listII: c.question.match?.right.map(bilingual) ?? null,
        options: c.question.options.map((o) => bilingual(o.text)),
        newsItem: c.news,
      }));
      const verdict = await this.call(
        'checker',
        {
          purpose: 'verify',
          system: verifierSystemPrompt(this.prompt),
          prompt: verifyPrompt(items),
          schema: SCHEMAS.verify,
          mockInput: { items },
        },
        (json) => VerificationSchema.parse(json),
      );
      const byIndex = new Map(verdict.results.map((r) => [r.index, r]));
      chunk.forEach((c, j) => {
        const r = byIndex.get(j);
        const text = c.question.question.en.slice(0, 100);
        if (!r) return log.warn(`${label}: no verdict for "${text}"`);
        const key = String(c.question.options.findIndex((o) => o.key === c.question.correct) + 1);
        const hard = r.issues.filter((x) => !SOFT_ISSUES.includes(x));
        if (r.answer !== key)
          return log.warn(`${label}: checker answered ${r.answer}, key is ${key} — dropped "${text}"`);
        if (r.confidence === 'low') return log.warn(`${label}: checker unsure — dropped "${text}"`);
        if (hard.length) return log.warn(`${label}: ${hard.join(', ')} — dropped "${text}"`);
        if (r.issues.includes('poor_telugu')) c.question = dropTelugu(c.question);
        passed.push(c);
      });
    }
    return passed;
  }

  private async newSetId(code: string): Promise<string> {
    const prefix = `AI-${code}-${compactDay(this.deps.day)}-`;
    return `${prefix}${pad2(await nextSequence(this.deps.db, 'sets', prefix))}`;
  }

  private buildSet(
    id: string,
    meta: Pick<QuestionSet, 'title' | 'kind' | 'section'> & { durationMin?: number },
    candidates: Candidate[],
  ): QuestionSet {
    const rand = seeded(id);
    const questions: Question[] = finalise(
      id,
      candidates.map((c) => shuffleOptions(c, rand)),
    );
    return {
      id,
      title: meta.title,
      kind: meta.kind,
      section: meta.section,
      exam: 'ORIGINAL',
      level: '5Y',
      examProfileId: this.deps.profile.id,
      durationMin: meta.durationMin,
      releaseAt: this.now().toISOString(),
      status: this.status,
      version: 1,
      questions,
    };
  }

  private async runSet(task: Extract<Task, { type: 'set' }>): Promise<TaskOutcome> {
    const { db, log } = this.deps;
    let news: NewsContext[] | undefined;
    if (task.section === 'CURRENT_AFFAIRS') {
      news = await recentNews(db, {
        maxAgeDays: this.deps.settings.content.newsMaxAgeDays,
        limit: Math.max(25, task.count * 2),
      });
      if (news.length < Math.ceil(task.count / 2)) {
        throw new Error(
          `Only ${news.length} recent news items available; current affairs need fresh news (check NEWS_FEEDS)`,
        );
      }
    }
    const { kept, rejected } = await this.verifiedQuestions({ ...task, news, label: task.title });
    const minimum = Math.ceil(task.count * this.deps.settings.content.minVerifiedRatio);
    if (kept.length < minimum) {
      throw new Error(`${task.title}: only ${kept.length}/${task.count} questions passed (need ${minimum})`);
    }
    const id = await this.newSetId(SECTION_CODE[task.section]);
    const set = this.buildSet(id, { title: task.title, kind: task.kind, section: task.section }, kept);
    await db.transaction(async (tx) => {
      await saveSet(tx, set, { origin: 'ai', generationSlot: task.slot, generationRunId: this.deps.runId });
      if (news)
        await markNewsUsed(tx, [...new Set(kept.map((c) => c.news?.id).filter((x): x is string => !!x))]);
    });
    log.info(`Saved ${id} (${set.questions.length} questions, ${this.status})`);
    return {
      kind: 'set',
      saved: [{ id, type: 'set', status: this.status, questions: set.questions.length }],
      rejected,
    };
  }

  /** A full model paper in the exam profile's pattern (parts, passage questions, duration). */
  private async runMock(slot: string): Promise<TaskOutcome> {
    const { db, log, profile } = this.deps;
    const pattern = paperPattern(profile);
    this.pyqCounts ??= await pyqTopicCounts(db);
    const caNeeded = pattern.sections.CURRENT_AFFAIRS;
    const news = caNeeded
      ? await recentNews(db, {
          maxAgeDays: Math.max(this.deps.settings.content.newsMaxAgeDays, 30),
          limit: 60,
        })
      : [];
    if (caNeeded && news.length < Math.min(20, caNeeded)) {
      throw new Error(
        `Model paper needs at least ${Math.min(20, caNeeded)} recent news items for current affairs; only ${news.length} available`,
      );
    }

    const BATCH = 15;
    const batchSpecs = (section: SectionId, total: number, exclude: TopicId[] = []) => {
      const { weights } = topicWeights(section, this.pyqCounts!, profile);
      for (const t of exclude) weights.delete(t);
      const allocation = allocate(total, weights);
      const pool: TopicId[] = [];
      for (const [t, n] of [...allocation].sort((a, b) => b[1] - a[1]))
        for (let i = 0; i < n; i++) pool.push(t);
      const batches = Math.ceil(total / BATCH);
      const specs: QuestionSpec[] = [];
      for (let b = 0; b < batches; b++) {
        const slice = pool.filter((_, i) => i % batches === b);
        if (!slice.length) continue;
        const counts = new Map<TopicId, number>();
        for (const t of slice) counts.set(t, (counts.get(t) ?? 0) + 1);
        specs.push({
          section,
          topics: [...counts.keys()],
          count: slice.length,
          passageQuestions: 0,
          matchingQuestions: section === 'CURRENT_AFFAIRS' ? 0 : 1,
          focus: `Topic split for this batch: ${[...counts].map(([t, n]) => `${topicLabel(t)} ×${n}`).join(', ')}`,
          news: section === 'CURRENT_AFFAIRS' ? news : undefined,
          label: `Model paper ${section} batch ${b + 1}`,
        });
      }
      return specs;
    };

    const parts: { section: SectionId; specs: QuestionSpec[] }[] = [];
    for (const { id: section } of profile.sections) {
      const size = pattern.sections[section];
      const passages = pattern.passageQuestions[section];
      if (!size) continue;
      // Passage questions are tagged with the part's reasoning topic when it has one.
      const passageTopic = passages
        ? (topicsOf(section).find((t) => t.includes('REASONING')) ?? topicsOf(section)[0])
        : undefined;
      const specs = batchSpecs(section, size - passages, passageTopic ? [passageTopic] : []);
      for (let left = passages, p = 1; left > 0; p++) {
        const count = Math.min(5, left);
        left -= count;
        specs.push({
          section,
          topics: [passageTopic!],
          count,
          passageQuestions: count,
          matchingQuestions: 0,
          label: `Model paper ${section} passage ${p}`,
        });
      }
      parts.push({ section, specs });
    }

    const all: Candidate[] = [];
    let rejected = 0;
    for (const part of parts) {
      const target = pattern.sections[part.section];
      const got: Candidate[] = [];
      for (const spec of part.specs) {
        const r = await this.verifiedQuestions(spec);
        got.push(...r.kept);
        rejected += r.rejected;
      }
      if (got.length < Math.ceil(target * 0.85)) {
        throw new Error(`Model paper: only ${got.length}/${target} questions passed for ${part.section}`);
      }
      all.push(...got);
    }

    const n = (await countMocks(db)) + 1;
    const id = await this.newSetId('MOCK');
    const total = all.length;
    const set = this.buildSet(
      id,
      {
        title: `${profile.name.replace(/\s*\(.*\)\s*$/, '')} model paper ${n} · ${displayDay(this.deps.day)}`,
        kind: 'mock',
        section: null,
        // The full duration for a (nearly) full paper; proportionally less if questions were dropped.
        durationMin:
          total >= pattern.total * 0.95
            ? pattern.durationMin
            : Math.max(10, Math.round((pattern.durationMin * total) / pattern.total)),
      },
      all,
    );
    await db.transaction(async (tx) => {
      await saveSet(tx, set, { origin: 'ai', generationSlot: slot, generationRunId: this.deps.runId });
      await markNewsUsed(tx, [...new Set(all.map((c) => c.news?.id).filter((x): x is string => !!x))]);
    });
    log.info(`Saved model paper ${id} (${total} questions, ${this.status})`);
    return { kind: 'mock', saved: [{ id, type: 'set', status: this.status, questions: total }], rejected };
  }

  /**
   * Previous-year papers arrive with official keys but no explanations. This writes them
   * against the official answer; where the writer disagrees with the key, nothing is
   * changed and the question is reported for a person to check.
   */
  private async runExplain(setId: string): Promise<TaskOutcome> {
    const { db, log } = this.deps;
    const found = await getSet(db, setId);
    if (!found) throw new Error(`Set ${setId} not found`);
    const { meta: _meta, ...set } = found;
    const missing = set.questions.filter((q) => !q.explanation);
    if (!missing.length) {
      log.info(`${setId}: every question already has an explanation`);
      return { kind: 'explain', saved: [], rejected: 0 };
    }
    const updates = new Map<string, Pick<Question, 'explanation' | 'lawVersionNote'>>();
    let disputed = 0;
    const size = Math.min(15, this.questionsPerCall || 15);
    for (let i = 0; i < missing.length; i += size) {
      const chunk = missing.slice(i, i + size);
      const items: ExplainItem[] = chunk.map((q, j) => ({
        index: j,
        passage: q.passage ? bilingual(q.passage.text) : null,
        question: bilingual(q.question),
        listI: q.match?.left.map(bilingual) ?? null,
        listII: q.match?.right.map(bilingual) ?? null,
        options: q.options.map((o) => bilingual(o.text)),
        officialAnswer: String(q.options.findIndex((o) => o.key === q.correct) + 1),
      }));
      const batch = await this.call(
        'writer',
        {
          purpose: 'explain',
          system: writerSystemPrompt(this.prompt),
          prompt: explainPrompt(items),
          schema: SCHEMAS.explain,
          mockInput: { items },
        },
        (json) => ExplanationBatchSchema.parse(json),
      );
      for (const r of batch.results) {
        const q = chunk[r.index];
        if (!q) continue;
        if (!r.agreesWithKey) {
          disputed += 1;
          log.warn(`${q.id}: the writer disputes the official key — ${r.explanation.en.slice(0, 300)}`);
          continue;
        }
        const explanation = this.text(r.explanation);
        if (explanation) {
          updates.set(q.id, { explanation, lawVersionNote: r.lawVersionNote?.trim() || q.lawVersionNote });
        }
      }
    }
    if (!updates.size) return { kind: 'explain', saved: [], rejected: disputed };
    const next: QuestionSet = {
      ...set,
      questions: set.questions.map((q) =>
        updates.has(q.id)
          ? {
              ...q,
              ...updates.get(q.id),
              source: q.source?.includes('explanation by AI')
                ? q.source
                : `${q.source ?? 'Previous-year paper'}; explanation by AI`,
            }
          : q,
      ),
    };
    const saved = await saveSet(db, next, { origin: found.meta.origin });
    log.info(
      `${setId}: added ${updates.size} explanations (v${saved.version}); ${disputed} disputed keys need a person to check`,
    );
    return {
      kind: 'explain',
      saved: [{ id: setId, type: 'set', status: set.status, questions: 0 }],
      rejected: disputed,
    };
  }

  // ───────────────────────────── Cards and notes ─────────────────────────────

  private async review(
    kind: 'concept card' | 'study note',
    content: unknown,
    label: string,
  ): Promise<boolean> {
    const verdict = await this.call(
      'checker',
      {
        purpose: 'review',
        system: reviewerSystemPrompt(this.prompt),
        prompt: reviewPrompt(kind, content),
        schema: SCHEMAS.review,
        mockInput: {},
      },
      (json) => DocReviewSchema.parse(json),
    );
    if (!verdict.approve) {
      this.deps.log.warn(
        `${label}: reviewer rejected (${verdict.issues.join('; ') || verdict.comment || 'no reason'})`,
      );
    }
    return verdict.approve;
  }

  private text(t: DraftText | null | undefined) {
    const l = toLocalized(t);
    return l && !this.telugu ? { en: l.en } : l;
  }

  private async runCard(slot: string, section: SectionId, topic: TopicId): Promise<TaskOutcome> {
    const { db, log } = this.deps;
    const label = `Card · ${topicLabel(topic)}`;
    const draft = await this.call(
      'writer',
      {
        purpose: 'card',
        system: writerSystemPrompt(this.prompt),
        prompt: cardPrompt({ section, topic, avoidTitles: await recentTitles(db, 'cards', topic) }),
        schema: SCHEMAS.card,
        mockInput: { topic, telugu: this.telugu },
      },
      (json) => DraftCardSchema.parse(json),
    );
    if ((await existingTitleHashes(db, 'cards', [titleHash(draft.title.en)])).size) {
      throw new Error(`${label}: a card titled "${draft.title.en}" already exists`);
    }
    const { quickChecks, ...cardContent } = draft;
    if (!(await this.review('concept card', cardContent, label))) {
      return { kind: 'card', saved: [], rejected: 1 };
    }

    const { candidates, rejected: invalid } = assembleQuestions(
      { passages: [], questions: quickChecks.map((q) => ({ ...q, topic, passageRef: null, newsRef: null })) },
      { section, allowedTopics: [topic], telugu: this.telugu },
    );
    const existing = await existingStemHashes(
      db,
      candidates.map((c) => c.stem),
    );
    const checks = (
      await this.verify(
        candidates.filter((c) => !existing.has(c.stem)),
        label,
      )
    ).slice(0, 2);

    const seq = await nextSequence(db, 'cards', `CARD-AI-${compactDay(this.deps.day)}-`);
    const cardId = `CARD-AI-${compactDay(this.deps.day)}-${pad2(seq)}`;
    let checkSet: QuestionSet | null = null;
    if (checks.length) {
      const setId = await this.newSetId('CHK');
      checkSet = this.buildSet(
        setId,
        { title: `Concept check · ${toLocalized(draft.title)!.en}`, kind: 'card_check', section },
        checks,
      );
    }
    const quickCheckIds = checkSet?.questions.map((q) => q.id) ?? [];
    const card: ConceptCard = ConceptCardSchema.parse({
      id: cardId,
      section,
      topic,
      subtopic: draft.subtopic?.trim() || undefined,
      title: this.text(draft.title),
      explanation: this.text(draft.explanation),
      example: this.text(draft.example),
      keyReferences: draft.keyReferences.map((r) => ({
        label: r.label,
        ...(r.detail ? { detail: r.detail } : {}),
      })),
      remember: this.text(draft.remember),
      trap: this.text(draft.trap),
      questionIds: [...new Set([...quickCheckIds, ...(await questionIdsForTopic(db, topic, 8))])],
      quickCheckIds,
      syllabus: [],
      sources: draft.sources,
      lawVersionDate:
        draft.lawVersionDate && /^\d{4}-\d{2}-\d{2}$/.test(draft.lawVersionDate)
          ? draft.lawVersionDate
          : undefined,
      reviewStatus: 'ai_verified',
      version: 1,
    });

    const saved: TaskOutcome['saved'] = [];
    await db.transaction(async (tx) => {
      if (checkSet) {
        await saveSet(tx, checkSet, { origin: 'ai', generationRunId: this.deps.runId });
        saved.push({
          id: checkSet.id,
          type: 'set',
          status: this.status,
          questions: checkSet.questions.length,
        });
      }
      await saveCard(tx, card, {
        origin: 'ai',
        status: this.status,
        generationSlot: slot,
        generationRunId: this.deps.runId,
      });
      saved.push({ id: card.id, type: 'card', status: this.status, questions: 0 });
    });
    log.info(`Saved card ${card.id} "${card.title.en}" with ${quickCheckIds.length} quick checks`);
    return { kind: 'card', saved, rejected: invalid.length + (candidates.length - checks.length) };
  }

  private async runMaterial(slot: string, section: SectionId, topic: TopicId): Promise<TaskOutcome> {
    const { db, log } = this.deps;
    const label = `Study note · ${topicLabel(topic)}`;
    const draft = await this.call(
      'writer',
      {
        purpose: 'material',
        system: writerSystemPrompt(this.prompt),
        prompt: materialPrompt({ section, topic, avoidTitles: await recentTitles(db, 'materials', topic) }),
        schema: SCHEMAS.material,
        mockInput: { topic, telugu: this.telugu },
      },
      (json) => DraftMaterialSchema.parse(json),
    );
    if ((await existingTitleHashes(db, 'materials', [titleHash(draft.title.en)])).size) {
      throw new Error(`${label}: a note titled "${draft.title.en}" already exists`);
    }
    if (!(await this.review('study note', draft, label))) return { kind: 'material', saved: [], rejected: 1 };

    const seq = await nextSequence(db, 'materials', `MAT-AI-${compactDay(this.deps.day)}-`);
    const material: StudyMaterial = StudyMaterialSchema.parse({
      id: `MAT-AI-${compactDay(this.deps.day)}-${pad2(seq)}`,
      section,
      topic,
      subtopic: draft.subtopic?.trim() || undefined,
      title: this.text(draft.title),
      summary: this.text(draft.summary),
      sections: draft.sections.map((s) => ({
        heading: this.text(s.heading),
        body: this.text(s.body),
        bullets: s.bullets.map((b) => this.text(b)).filter(Boolean),
      })),
      keyPoints: draft.keyPoints.map((p) => this.text(p)).filter(Boolean),
      keyReferences: draft.keyReferences.map((r) => ({
        label: r.label,
        ...(r.detail ? { detail: r.detail } : {}),
      })),
      cardIds: await cardIdsForTopic(db, topic, 4),
      questionIds: await questionIdsForTopic(db, topic, 10),
      readMinutes: Math.min(Math.max(draft.readMinutes, 1), 30),
      sources: draft.sources,
      lawVersionDate:
        draft.lawVersionDate && /^\d{4}-\d{2}-\d{2}$/.test(draft.lawVersionDate)
          ? draft.lawVersionDate
          : undefined,
      reviewStatus: 'ai_verified',
      version: 1,
    });
    await saveMaterial(db, material, {
      origin: 'ai',
      status: this.status,
      generationSlot: slot,
      generationRunId: this.deps.runId,
    });
    log.info(`Saved study note ${material.id} "${material.title.en}"`);
    return {
      kind: 'material',
      saved: [{ id: material.id, type: 'material', status: this.status, questions: 0 }],
      rejected: 0,
    };
  }
}
