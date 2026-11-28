import { describe, expect, it } from 'vitest';

import { loadConfig } from '../src/config';
import { TOPICS_BY_SECTION, type TopicId } from '../src/content/shared';
import { assembleQuestions, finalise, shuffleOptions } from '../src/generation/assemble';
import { allocate, ESTIMATED_TOPIC_MIX, TG_PAPER, topicWeights } from '../src/generation/blueprint';
import type { DraftQuestion } from '../src/generation/drafts';
import { toStructuredSchema } from '../src/generation/llm/types';
import { DraftQuestionBatchSchema } from '../src/generation/drafts';
import { parseFeed } from '../src/generation/news';
import { dailyPlan, rankTopics } from '../src/generation/planner';
import { seeded } from '../src/lib/hash';
import { rssFeed } from './helpers';

const draft = (over: Partial<DraftQuestion> = {}): DraftQuestion => ({
  topic: 'CONSTITUTION',
  subtopic: null,
  difficulty: 'easy',
  passageRef: null,
  question: { en: 'Which Article protects life and personal liberty?', te: null },
  listI: null,
  listII: null,
  options: [
    { en: 'Article 14', te: null },
    { en: 'Article 19', te: null },
    { en: 'Article 21', te: null },
    { en: 'Article 32', te: null },
  ],
  correctOption: '3',
  explanation: { en: 'Article 21 protects life and personal liberty.', te: null },
  lawVersionNote: null,
  newsRef: null,
  ...over,
});

const ctx = {
  section: 'LAW_APTITUDE' as const,
  allowedTopics: ['CONSTITUTION', 'LEGAL_REASONING'] as TopicId[],
  telugu: false,
};

describe('config', () => {
  it('requires a strong admin token in production', () => {
    expect(() =>
      loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgres://x/y', ADMIN_TOKEN: 'short' }),
    ).toThrow(/ADMIN_TOKEN/);
  });
  it('refuses the mock model in production unless allowed', () => {
    const base = {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://x/y',
      ADMIN_TOKEN: 'x'.repeat(32),
      LLM_PROVIDER: 'mock',
    };
    expect(() => loadConfig(base)).toThrow(/mock/);
    expect(loadConfig({ ...base, ALLOW_MOCK_LLM: 'true' }).llmProvider).toBe('mock');
  });
  it('uses Anthropic when a key is set and pauses generation otherwise', () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://x/y' }).llmProvider).toBe('none');
    const c = loadConfig({ DATABASE_URL: 'postgres://x/y', ANTHROPIC_API_KEY: 'sk-test' });
    expect(c.llmProvider).toBe('anthropic');
    expect(c.ANTHROPIC_MODEL).toBe('claude-opus-5-5');
  });
  it('turns on TLS for external Render database URLs', () => {
    expect(
      loadConfig({ DATABASE_URL: 'postgres://u:p@dpg-abc-a.oregon-postgres.render.com/db' }).databaseSsl,
    ).toBe(true);
    expect(loadConfig({ DATABASE_URL: 'postgres://u:p@dpg-abc-a/db' }).databaseSsl).toBe(false);
  });
});

describe('TG LAWCET blueprint', () => {
  it('estimates match the official part sizes', () => {
    for (const [section, total] of Object.entries(TG_PAPER.sections)) {
      const sum = Object.values(ESTIMATED_TOPIC_MIX[section as keyof typeof TG_PAPER.sections]).reduce(
        (a, b) => a + (b ?? 0),
        0,
      );
      expect(sum).toBe(total);
    }
  });
  it('switches to previous-year weights once enough PYQs are tagged', () => {
    expect(topicWeights('LAW_APTITUDE', new Map()).source).toBe('estimate');
    const pyq = new Map([
      ['CONSTITUTION', 80],
      ['TORTS', 20],
    ]);
    const w = topicWeights('LAW_APTITUDE', pyq);
    expect(w.source).toBe('pyq');
    expect(w.weights.get('CONSTITUTION')!).toBeGreaterThan(w.weights.get('TORTS')!);
  });
  it('allocates exactly the requested number of questions', () => {
    const { weights } = topicWeights('GK_MA', new Map());
    const a = allocate(30, weights);
    expect([...a.values()].reduce((x, y) => x + y, 0)).toBe(30);
  });
});

describe('planner', () => {
  const config = {
    SETS_PER_DAY: 4,
    QUESTIONS_PER_SET: 15,
    CARDS_PER_DAY: 2,
    MATERIALS_PER_DAY: 1,
    WEEKLY_MOCK_DAY: 'SUN' as const,
  };
  it('rotates Law, GK, Law, Current affairs and adds the Sunday model paper', () => {
    const plan = dailyPlan({ day: '2026-11-29', config, coverage: new Map(), pyqCounts: new Map() });
    const sections = plan.tasks
      .filter((t) => t.type === 'set')
      .map((t) => (t.type === 'set' ? t.section : ''));
    expect(sections.filter((s) => s === 'LAW_APTITUDE')).toHaveLength(2);
    expect(sections).toContain('GK_MA');
    expect(sections).toContain('CURRENT_AFFAIRS');
    expect(plan.tasks.some((t) => t.type === 'mock')).toBe(true);
    expect(plan.tasks.filter((t) => t.type === 'card')).toHaveLength(2);
    expect(new Set(plan.tasks.map((t) => t.slot)).size).toBe(plan.tasks.length);
  });
  it('fills the topic furthest below its TG share first', () => {
    // Every topic exactly at its share of a 600-question bank, except Torts with none.
    const { weights } = topicWeights('LAW_APTITUDE', new Map());
    const coverage = new Map(
      (TOPICS_BY_SECTION.LAW_APTITUDE as readonly TopicId[]).map((t) => [
        t,
        {
          topic: t,
          section: 'LAW_APTITUDE',
          questions: t === 'TORTS' ? 0 : Math.round((weights.get(t) ?? 0) * 600),
          cards: 0,
          materials: 0,
        },
      ]),
    );
    expect(rankTopics('LAW_APTITUDE', 'questions', coverage, new Map(), 'seed')[0]).toBe('TORTS');
  });
  it('has no model paper on other days', () => {
    const plan = dailyPlan({ day: '2026-11-28', config, coverage: new Map(), pyqCounts: new Map() });
    expect(plan.tasks.some((t) => t.type === 'mock')).toBe(false);
  });
});

describe('assembling drafts', () => {
  it('accepts a valid question as ai_verified content', () => {
    const { candidates, rejected } = assembleQuestions({ passages: [], questions: [draft()] }, ctx);
    expect(rejected).toHaveLength(0);
    expect(candidates[0].question.correct).toBe('C');
    expect(candidates[0].question.reviewStatus).toBe('ai_verified');
  });
  it('rejects duplicate options, wrong topics and broken matching lists', () => {
    const dupe = draft({
      options: [
        { en: 'A', te: null },
        { en: 'a', te: null },
        { en: 'B', te: null },
        { en: 'C', te: null },
      ],
    });
    const topic = draft({ topic: 'HISTORY' });
    const lists = draft({
      listI: [
        { en: 'x', te: null },
        { en: 'y', te: null },
      ],
      listII: null,
    });
    const { candidates, rejected } = assembleQuestions(
      { passages: [], questions: [dupe, topic, lists] },
      ctx,
    );
    expect(candidates).toHaveLength(0);
    expect(rejected.map((r) => r.reason)).toEqual([
      'two options are the same',
      'topic HISTORY not allowed here',
      'matching question needs both lists',
    ]);
  });
  it('requires a known news item for current affairs', () => {
    const news = new Map([
      ['n1', { id: 'n1', title: 'T', summary: null, source: 'PIB', publishedAt: null, url: 'https://x' }],
    ]);
    const caCtx = {
      section: 'CURRENT_AFFAIRS' as const,
      allowedTopics: ['SCHEMES'] as TopicId[],
      telugu: false,
      news,
    };
    const ok = assembleQuestions(
      { passages: [], questions: [draft({ topic: 'SCHEMES', newsRef: 'n1' })] },
      caCtx,
    );
    const bad = assembleQuestions(
      { passages: [], questions: [draft({ topic: 'SCHEMES', newsRef: 'nope' })] },
      caCtx,
    );
    expect(ok.candidates[0].question.source).toContain('PIB');
    expect(bad.candidates).toHaveLength(0);
  });
  it('drops Telugu when Telugu generation is off', () => {
    const { candidates } = assembleQuestions(
      { passages: [], questions: [draft({ question: { en: 'Q?', te: 'ప్ర?' } })] },
      ctx,
    );
    expect(candidates[0].question.question.te).toBeUndefined();
  });
  it('shuffles options but keeps the right answer, and never shuffles positional options', () => {
    const { candidates } = assembleQuestions(
      {
        passages: [],
        questions: [
          draft(),
          draft({
            options: [
              { en: 'Only 1', te: null },
              { en: 'Only 2', te: null },
              { en: 'Both 1 and 2', te: null },
              { en: 'Neither 1 nor 2', te: null },
            ],
          }),
        ],
      },
      ctx,
    );
    const rand = seeded('x');
    for (let i = 0; i < 20; i++) {
      const q = shuffleOptions(candidates[0], rand);
      expect(q.options.find((o) => o.key === q.correct)!.text.en).toBe('Article 21');
    }
    expect(candidates[1].shufflable).toBe(false);
    expect(shuffleOptions(candidates[1], rand)).toBe(candidates[1].question);
  });
  it('gives final ids and set-scoped passage ids', () => {
    const passageText = 'P'.repeat(300);
    const { candidates } = assembleQuestions(
      {
        passages: [{ ref: 'P1', title: null, text: { en: passageText, te: null } }],
        questions: [
          draft({ topic: 'LEGAL_REASONING', passageRef: 'P1' }),
          draft({ question: { en: 'Second?', te: null } }),
        ],
      },
      ctx,
    );
    const qs = finalise(
      'AI-LAW-261128-01',
      candidates.map((c) => c.question),
    );
    expect(qs.map((q) => q.id)).toEqual(['AI-LAW-261128-01-Q001', 'AI-LAW-261128-01-Q002']);
    expect(qs[0].passage?.id).toBe('AI-LAW-261128-01-P1');
  });
});

describe('structured output schema', () => {
  it('closes every object and strips constraints the API does not support', () => {
    const s = JSON.stringify(toStructuredSchema(DraftQuestionBatchSchema));
    expect(s).not.toMatch(/minItems|maxItems|minLength|"\$schema"/);
    expect(s).toMatch(/"additionalProperties":false/);
  });
});

describe('news feeds', () => {
  it('parses RSS items and cleans HTML', () => {
    const items = parseFeed(rssFeed(3));
    expect(items).toHaveLength(3);
    expect(items[0].summary).toBe('Details & facts 0');
    expect(items[0].publishedAt).toBeInstanceOf(Date);
  });
  it('parses Atom entries', () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>A</title><link href="https://a.test/1" rel="alternate"/><updated>2026-11-01T00:00:00Z</updated><summary>S</summary></entry></feed>`;
    expect(parseFeed(xml)).toEqual([
      { url: 'https://a.test/1', title: 'A', summary: 'S', publishedAt: new Date('2026-11-01T00:00:00Z') },
    ]);
  });
});
