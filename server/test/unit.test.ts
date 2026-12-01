import { describe, expect, it } from 'vitest';

import { loadConfig } from '../src/config';
import { loadRepoProfiles } from '../src/content/bootstrap';
import { type TopicId } from '../src/content/shared';
import { createDatabase } from '../src/db/client';
import { assembleQuestions, finalise, shuffleOptions } from '../src/generation/assemble';
import { allocate, paperPattern, topicWeights } from '../src/generation/blueprint';
import type { DraftQuestion } from '../src/generation/drafts';
import { toStructuredSchema } from '../src/generation/llm/types';
import { DraftQuestionBatchSchema } from '../src/generation/drafts';
import { parseFeed } from '../src/generation/news';
import { splitBatch } from '../src/generation/generator';
import { dailyPlan, rankTopics, sectionRotation } from '../src/generation/planner';
import { verifyPrompt } from '../src/generation/prompts';
import { seeded } from '../src/lib/hash';
import { defaultSettings } from '../src/settings';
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
    expect(loadConfig({ ...base, ALLOW_MOCK_LLM: 'true' }).writers).toEqual(['mock']);
  });
  it('uses every provider with a key, and a different one to check', () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://x/y' }).writers).toEqual([]);
    const c = loadConfig({
      DATABASE_URL: 'postgres://x/y',
      ANTHROPIC_API_KEY: 'sk-a',
      GEMINI_API_KEY: 'g',
      GROQ_API_KEY: 'q',
    });
    expect(c.writers).toEqual(['anthropic', 'gemini', 'groq']);
    expect(c.checkers[0]).not.toBe(c.writers[0]);
    const onlyGroq = loadConfig({
      DATABASE_URL: 'postgres://x/y',
      GROQ_API_KEY: 'q',
      LLM_WRITERS: 'gemini,groq',
    });
    expect(onlyGroq.writers).toEqual(['groq']);
    expect(onlyGroq.warnings[0]).toMatch(/gemini.*no API key/);
  });
  it('rejects an unknown generation time zone', () => {
    expect(() =>
      loadConfig({ DATABASE_URL: 'postgres://x/y', GENERATION_TIMEZONE: 'Asia/Kolkatta' }),
    ).toThrow(/GENERATION_TIMEZONE/);
    expect(
      loadConfig({ DATABASE_URL: 'postgres://x/y', GENERATION_TIMEZONE: 'Asia/Kolkata' }).GENERATION_TIMEZONE,
    ).toBe('Asia/Kolkata');
  });
  it('turns on TLS for external Render database URLs', () => {
    expect(
      loadConfig({ DATABASE_URL: 'postgres://u:p@dpg-abc-a.oregon-postgres.render.com/db' }).databaseSsl,
    ).toBe(true);
    expect(loadConfig({ DATABASE_URL: 'postgres://u:p@dpg-abc-a/db' }).databaseSsl).toBe(false);
  });
});

const profile = loadRepoProfiles().find((p) => p.id === 'TG_LAWCET_5Y')!;

describe('exam blueprint (from content/exam-profiles.yaml)', () => {
  it('reads the paper pattern from the profile, not from code', () => {
    const pattern = paperPattern(profile);
    expect(pattern.total).toBe(profile.sections.reduce((n, s) => n + s.questionCount, 0));
    expect(pattern.durationMin).toBe(profile.durationMin);
    // The profile's topic weights add up to each part's size.
    for (const s of profile.sections) {
      expect(s.topics.reduce((n, t) => n + t.weight, 0)).toBe(s.questionCount);
    }
  });
  it('follows a changed pattern', () => {
    const changed = {
      ...profile,
      sections: profile.sections.map((s) => ({ ...s, questionCount: s.questionCount * 2 })),
    };
    expect(paperPattern(changed).sections.LAW_APTITUDE).toBe(2 * paperPattern(profile).sections.LAW_APTITUDE);
  });
  it('switches to previous-year weights once enough PYQs are tagged', () => {
    expect(topicWeights('LAW_APTITUDE', new Map(), profile).source).toBe('estimate');
    const pyq = new Map([
      ['CONSTITUTION', 80],
      ['TORTS', 20],
    ]);
    const w = topicWeights('LAW_APTITUDE', pyq, profile);
    expect(w.source).toBe('pyq');
    expect(w.weights.get('CONSTITUTION')!).toBeGreaterThan(w.weights.get('TORTS')!);
  });
  it('allocates exactly the requested number of questions', () => {
    const { weights } = topicWeights('GK_MA', new Map(), profile);
    const a = allocate(30, weights);
    expect([...a.values()].reduce((x, y) => x + y, 0)).toBe(30);
  });
  it('rotates parts in proportion to their size', () => {
    const rotation = sectionRotation(profile);
    const law = rotation.filter((s) => s === 'LAW_APTITUDE').length;
    expect(law / rotation.length).toBeCloseTo(60 / 120, 1);
  });
});

describe('planner', () => {
  const settings = {
    daily: { cards: 5, notes: 1, practiceSets: 0, questionsPerSet: 15 },
    papers: { days: ['SUN' as const], perDay: 1 },
  };
  it('plans 5 cards and a note every day and a paper on the chosen weekday', () => {
    const sunday = dailyPlan({
      day: '2026-11-29',
      settings,
      profile,
      coverage: new Map(),
      pyqCounts: new Map(),
    });
    expect(sunday.tasks.filter((t) => t.type === 'mock')).toHaveLength(1);
    expect(sunday.tasks.filter((t) => t.type === 'card')).toHaveLength(5);
    expect(sunday.tasks.filter((t) => t.type === 'material')).toHaveLength(1);
    expect(sunday.tasks.filter((t) => t.type === 'set')).toHaveLength(0);
    const saturday = dailyPlan({
      day: '2026-11-28',
      settings,
      profile,
      coverage: new Map(),
      pyqCounts: new Map(),
    });
    expect(saturday.tasks.some((t) => t.type === 'mock')).toBe(false);
    expect(new Set(sunday.tasks.map((t) => t.slot)).size).toBe(sunday.tasks.length);
  });
  it('follows the settings: two papers on two days, practice sets on', () => {
    const custom = {
      daily: { cards: 0, notes: 0, practiceSets: 4, questionsPerSet: 10 },
      papers: { days: ['WED' as const, 'SAT' as const], perDay: 2 },
    };
    const plan = dailyPlan({
      day: '2026-11-28',
      settings: custom,
      profile,
      coverage: new Map(),
      pyqCounts: new Map(),
    });
    expect(plan.tasks.filter((t) => t.type === 'mock')).toHaveLength(2);
    const sets = plan.tasks.filter((t) => t.type === 'set');
    expect(sets).toHaveLength(4);
    expect(sets.every((t) => t.type === 'set' && t.count === 10)).toBe(true);
  });
  it('fills the topic furthest below its share first', () => {
    // Every topic exactly at its share of a 600-question bank, except Torts with none.
    const { weights } = topicWeights('LAW_APTITUDE', new Map(), profile);
    const coverage = new Map(
      [...weights.keys()].map((t) => [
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
    expect(rankTopics('LAW_APTITUDE', 'questions', coverage, new Map(), 'seed', new Set(), profile)[0]).toBe(
      'TORTS',
    );
  });
  it('plans new topics added to the profile', () => {
    const extended = {
      ...profile,
      sections: profile.sections.map((s) =>
        s.id === 'GK_MA'
          ? {
              ...s,
              topics: [...s.topics, { id: 'TELANGANA_MOVEMENT', label: 'Telangana Movement', weight: 30 }],
            }
          : s,
      ),
    };
    expect(rankTopics('GK_MA', 'cards', new Map(), new Map(), 'x', new Set(), extended)[0]).toBe(
      'TELANGANA_MOVEMENT',
    );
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

describe('small model calls (free tiers)', () => {
  it('splits a batch into calls of at most "questions per model call"', () => {
    expect(splitBatch(18, 0)).toEqual([18]);
    expect(splitBatch(18, 20)).toEqual([18]);
    expect(splitBatch(18, 5)).toEqual([5, 5, 5, 3]);
    expect(splitBatch(6, 5)).toEqual([5, 1]);
  });

  it('defaults to no limit, and reads a first-start value from the environment', () => {
    const base = { DATABASE_URL: 'postgres://x/y' };
    expect(defaultSettings(loadConfig(base)).content.questionsPerCall).toBe(0);
    expect(defaultSettings(loadConfig({ ...base, QUESTIONS_PER_CALL: '5' })).content.questionsPerCall).toBe(
      5,
    );
  });

  it('sends a shared comprehension passage once, not with every question', () => {
    const item = (index: number, passage: string | null) => ({
      index,
      passage,
      question: `Question ${index}`,
      listI: null,
      listII: null,
      options: ['a', 'b', 'c', 'd'],
      newsItem: null,
    });
    const passage = 'A long legal comprehension passage about consideration.';
    const prompt = verifyPrompt([item(0, passage), item(1, passage), item(2, null)]);
    expect(prompt.split(passage)).toHaveLength(2);
    expect(prompt).toContain('"passageId": "P1"');
    expect(prompt).toContain('"passageId": null');
    expect(verifyPrompt([item(0, null)])).not.toContain('<passages>');
  });
});

describe('database connections (Neon pooled + direct)', () => {
  const pooled = 'postgresql://u:p@ep-x-pooler.c-2.ap-southeast-2.aws.neon.tech/neondb?sslmode=require';
  const direct = 'postgresql://u:p@ep-x.c-2.ap-southeast-2.aws.neon.tech/neondb?sslmode=require';

  it('keeps session state (migrations, advisory locks) on the direct connection', async () => {
    const both = createDatabase({ ...loadConfig({ DATABASE_URL: pooled, DATABASE_URL_UNPOOLED: direct }) });
    expect(both.sessionPool).not.toBe(both.pool);
    expect(both.sessionPool.options.connectionString).toBe(direct);
    expect(both.pool.options.connectionString).toBe(pooled);
    await both.close();

    const one = createDatabase(loadConfig({ DATABASE_URL: direct }));
    expect(one.sessionPool).toBe(one.pool);
    await one.close();
  });

  it('warns when only a pooled connection is configured', () => {
    expect(loadConfig({ DATABASE_URL: pooled }).warnings.join(' ')).toMatch(/DATABASE_URL_UNPOOLED/);
    expect(loadConfig({ DATABASE_URL: pooled, DATABASE_URL_UNPOOLED: direct }).warnings).toEqual([]);
    expect(loadConfig({ DATABASE_URL: direct }).warnings).toEqual([]);
  });
});
