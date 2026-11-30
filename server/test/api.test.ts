/**
 * End-to-end tests against a real Postgres (TEST_DATABASE_URL) with the offline mock model:
 * the public sync API, admin API, the generation pipeline, PYQ import and corrections.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { devices } from '../src/db/schema';
import { ConceptCardSchema, QuestionSetSchema, StudyMaterialSchema } from '../src/content/shared';

import { testServer } from './helpers';

type Ctx = Awaited<ReturnType<typeof testServer>>;
let ctx: Ctx;

beforeAll(async () => {
  ctx = await testServer();
});
afterAll(async () => {
  await ctx?.close();
});

const json = <T = Record<string, any>>(res: { body: string }) => JSON.parse(res.body) as T; // eslint-disable-line @typescript-eslint/no-explicit-any

describe('health and security', () => {
  it('reports health and database readiness', async () => {
    expect(json(await ctx.app.inject('/health')).ok).toBe(true);
    expect(json(await ctx.app.inject('/health/ready')).database).toBe('up');
  });

  it('protects the admin API with the token', async () => {
    expect((await ctx.app.inject('/admin/api/overview')).statusCode).toBe(401);
    const wrong = await ctx.app.inject({
      url: '/admin/api/overview',
      headers: { authorization: 'Bearer nope' },
    });
    expect(wrong.statusCode).toBe(401);
    const ok = await ctx.app.inject({ url: '/admin/api/overview', headers: ctx.auth });
    expect(ok.statusCode).toBe(200);
    expect(json(ok).exam).toBe('TG LAWCET (5-year LLB)');
  });

  it('serves the admin page with security headers', async () => {
    const res = await ctx.app.inject('/admin');
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-security-policy']).toContain("script-src 'self'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('returns JSON errors for bad input and unknown routes', async () => {
    const bad = await ctx.app.inject({ method: 'POST', url: '/v1/sets/batch', payload: { ids: [] } });
    expect(bad.statusCode).toBe(400);
    expect(json(bad).error).toBe('bad_request');
    expect((await ctx.app.inject('/nope')).statusCode).toBe(404);
  });
});

describe('automatic generation', () => {
  let runId: string;

  it('runs the daily plan and publishes verified content', async () => {
    const r = await ctx.generation.run({ plan: 'daily', day: '2026-11-29' }, 'test');
    runId = r.runId;
    expect(r.status).toBe('succeeded');
    // Default settings: Sunday model paper + 5 concept cards (each with a quick-check set) + 1 note.
    expect(r.stats.papers).toBe(1);
    expect(r.stats.sets).toBe(6);
    expect(r.stats.cards).toBe(5);
    expect(r.stats.materials).toBe(1);
    expect(r.stats.published.length).toBe(12);
    expect(Object.keys(r.stats.models ?? {})).toEqual(['mock:offline']);
  });

  it('never duplicates a day when the plan runs again', async () => {
    const again = await ctx.generation.run({ plan: 'daily', day: '2026-11-29' }, 'test');
    expect(again.status).toBe('skipped');
    expect(again.stats.skipped).toBeGreaterThan(0);
  });

  it('builds a full TG LAWCET model paper: 30 + 30 + 60 with 10 passage questions', async () => {
    const m = json<{ sets: { id: string }[] }>(await ctx.app.inject('/v1/manifest'));
    const mockId = m.sets.find((s) => s.id.startsWith('AI-MOCK-'))!.id;
    const res = json<{ sets: unknown[] }>(
      await ctx.app.inject({ method: 'POST', url: '/v1/sets/batch', payload: { ids: [mockId] } }),
    );
    const paper = QuestionSetSchema.parse(res.sets[0]);
    expect(paper.kind).toBe('mock');
    expect(paper.questions).toHaveLength(120);
    expect(paper.durationMin).toBe(90);
    const by = (s: string) => paper.questions.filter((q) => q.section === s).length;
    expect([by('GK_MA'), by('CURRENT_AFFAIRS'), by('LAW_APTITUDE')]).toEqual([30, 30, 60]);
    expect(paper.questions.filter((q) => q.passage).length).toBe(10);
    expect(paper.questions.every((q) => q.reviewStatus === 'ai_verified')).toBe(true);
    expect(
      paper.questions
        .filter((q) => q.section === 'CURRENT_AFFAIRS')
        .every((q) => q.source?.includes('news.test')),
    ).toBe(true);
  });

  it('records the run with a readable log', async () => {
    const res = json<{ run: { status: string; log: { message: string }[] } }>(
      await ctx.app.inject({ url: `/admin/api/runs/${runId}`, headers: ctx.auth }),
    );
    expect(res.run.status).toBe('succeeded');
    expect(res.run.log.some((l) => l.message.includes('Saved'))).toBe(true);
  });

  it('rejects a second run while one holds the lock', async () => {
    const first = ctx.generation.start(
      { plan: 'custom', tasks: [{ type: 'set', section: 'GK_MA', count: 5 }] },
      'test',
    );
    const { runId: id } = await first;
    await expect(
      ctx.generation.start({ plan: 'custom', tasks: [{ type: 'set', section: 'GK_MA', count: 5 }] }, 'test'),
    ).rejects.toThrow(/already in progress/);
    // Wait for the first to finish so later tests start clean.
    for (let i = 0; i < 50; i++) {
      const r = json<{ run: { status: string } }>(
        await ctx.app.inject({ url: `/admin/api/runs/${id}`, headers: ctx.auth }),
      );
      if (r.run.status !== 'running') break;
      await new Promise((r2) => setTimeout(r2, 100));
    }
  });

  it('starts runs from the admin API', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/admin/api/generate',
      headers: ctx.auth,
      payload: { plan: 'custom', tasks: [{ type: 'material', section: 'LAW_APTITUDE', topic: 'TORTS' }] },
    });
    expect(res.statusCode).toBe(202);
    const { runId: id } = json<{ runId: string }>(res);
    let status = 'running';
    for (let i = 0; i < 50 && status === 'running'; i++) {
      await new Promise((r) => setTimeout(r, 100));
      status = json<{ run: { status: string } }>(
        await ctx.app.inject({ url: `/admin/api/runs/${id}`, headers: ctx.auth }),
      ).run.status;
    }
    expect(status).toBe('succeeded');
  });
});

describe('public sync API', () => {
  it('lists released content and serves it in the app schema', async () => {
    const m = json<{
      sets: { id: string; version: number }[];
      cards: { id: string }[];
      materials: { id: string }[];
    }>(await ctx.app.inject('/v1/manifest'));
    expect(m.sets.length).toBeGreaterThan(0);
    expect((m as unknown as { examProfiles: { id: string }[] }).examProfiles.map((p) => p.id)).toEqual([
      'TG_LAWCET_5Y',
    ]);
    const sets = json<{ sets: unknown[] }>(
      await ctx.app.inject({
        method: 'POST',
        url: '/v1/sets/batch',
        payload: { ids: m.sets.map((s) => s.id) },
      }),
    ).sets;
    for (const s of sets) QuestionSetSchema.parse(s);
    const cards = json<{ cards: unknown[] }>(
      await ctx.app.inject({
        method: 'POST',
        url: '/v1/cards/batch',
        payload: { ids: m.cards.map((c) => c.id) },
      }),
    ).cards;
    for (const c of cards) {
      const card = ConceptCardSchema.parse(c);
      expect(card.quickCheckIds.length).toBeGreaterThan(0);
    }
    const materials = json<{ materials: unknown[] }>(
      await ctx.app.inject({
        method: 'POST',
        url: '/v1/materials/batch',
        payload: { ids: m.materials.map((x) => x.id) },
      }),
    ).materials;
    expect(materials.length).toBe(m.materials.length);
    for (const x of materials) StudyMaterialSchema.parse(x);
  });

  it('hides drafts and future sets until they are released', async () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const set = {
      id: 'TG-2099-5Y-S1',
      title: 'Future',
      kind: 'topic_set',
      section: 'LAW_APTITUDE',
      releaseAt: future,
      status: 'published',
      questions: [
        {
          id: 'TG-2099-5Y-S1-Q001',
          setId: 'TG-2099-5Y-S1',
          position: 1,
          section: 'LAW_APTITUDE',
          topic: 'TORTS',
          question: { en: 'Future question?' },
          options: ['a', 'b', 'c', 'd'].map((t, i) => ({ key: 'ABCD'[i], text: { en: t } })),
          correct: 'A',
          explanation: { en: 'Because.' },
          reviewStatus: 'reviewed',
        },
      ],
    };
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/admin/api/content/import',
      headers: ctx.auth,
      payload: { sets: [set] },
    });
    expect(json(res).sets[0].action).toBe('create');
    const m = json<{ sets: { id: string }[] }>(await ctx.app.inject('/v1/manifest'));
    expect(m.sets.some((s) => s.id === 'TG-2099-5Y-S1')).toBe(false);
    expect((await ctx.app.inject('/v1/sets/TG-2099-5Y-S1')).statusCode).toBe(404);
  });

  it('accepts problem reports and push tokens', async () => {
    const report = await ctx.app.inject({
      method: 'POST',
      url: '/v1/reports',
      payload: {
        questionId: 'AI-X-Q001',
        reason: 'wrong_answer',
        note: 'Key looks wrong',
        appVersion: '1.0.0',
      },
    });
    expect(report.statusCode).toBe(201);
    const bad = await ctx.app.inject({
      method: 'POST',
      url: '/v1/reports',
      payload: { questionId: 'x', reason: 'spam' },
    });
    expect(bad.statusCode).toBe(400);
    const dev = await ctx.app.inject({
      method: 'POST',
      url: '/v1/devices',
      payload: { token: 'ExponentPushToken[abcdefghijklmnop]', platform: 'android', appVersion: '1.0.0' },
    });
    expect(dev.statusCode).toBe(200);
    expect(
      (
        await ctx.app.inject({
          method: 'POST',
          url: '/v1/devices',
          payload: { token: 'not-a-token', platform: 'android' },
        })
      ).statusCode,
    ).toBe(400);
    const reports = json<{ reports: { reason: string }[] }>(
      await ctx.app.inject({ url: '/admin/api/reports', headers: ctx.auth }),
    );
    expect(reports.reports[0].reason).toBe('wrong_answer');
  });
});

describe('push notifications', () => {
  it('sends to registered devices and switches off dead tokens', async () => {
    await ctx.database.db
      .insert(devices)
      .values({ token: 'ExponentPushToken[DeadDeadDeadDead]', platform: 'android' });
    const res = json<{ sent: number; disabled: number }>(
      await ctx.app.inject({ method: 'POST', url: '/admin/api/push/test', headers: ctx.auth }),
    );
    expect(res.sent).toBe(1);
    expect(res.disabled).toBe(1);
  });
});

describe('previous-year papers', () => {
  const header =
    'section,topic,q_en,opt_1_en,opt_2_en,opt_3_en,opt_4_en,correct,expl_en,passage_id,passage_en';
  const passage = 'A principle: '.padEnd(320, 'x');
  const rows = [
    'LAW_APTITUDE,CONSTITUTION,"Which Article abolishes untouchability?",Article 14,Article 15,Article 17,Article 21,3,,,',
    'LAW_APTITUDE,LEGAL_MAXIMS,"Audi alteram partem means:",Hear the other side,Let the buyer beware,No one is above law,Ignorance of law excuses,1,Natural justice.,,',
    `LAW_APTITUDE,LEGAL_REASONING,"Based on the passage, is A liable?",Yes,No,Only partly,Cannot say,2,,P1,"${passage}"`,
    'GK_MA,TELANGANA,"Telangana was formed on:",2 June 2014,1 November 1956,15 August 2014,26 January 2015,1,,,',
  ];

  it('checks a paper without saving it', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/admin/api/pyq/import',
      headers: ctx.auth,
      payload: { csv: [header, ...rows].join('\n'), year: 2025, shift: 1, officialKey: true, dryRun: true },
    });
    const body = json(res);
    expect(res.statusCode).toBe(200);
    expect(body.errors).toEqual([]);
    expect(body.questions).toBe(4);
    expect(body.missingExplanations).toBe(3);
    const m = json<{ sets: { id: string }[] }>(await ctx.app.inject('/v1/manifest'));
    expect(m.sets.some((s) => s.id === 'TG-2025-5Y-S1')).toBe(false);
  });

  it('reports row errors and requires the official-key confirmation', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/admin/api/pyq/import',
      headers: ctx.auth,
      payload: {
        csv: [header, 'LAW_APTITUDE,ASTROLOGY,"Q?",a,b,c,d,9,,,'].join('\n'),
        year: 2025,
        officialKey: true,
      },
    });
    expect(res.statusCode).toBe(422);
    expect(json(res).errors.length).toBeGreaterThan(0);
    const noConfirm = await ctx.app.inject({
      method: 'POST',
      url: '/admin/api/pyq/import',
      headers: ctx.auth,
      payload: { csv: [header, ...rows].join('\n'), year: 2025 },
    });
    expect(noConfirm.statusCode).toBe(400);
  });

  it('imports a paper, writes missing explanations and steers the generator', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/admin/api/pyq/import',
      headers: ctx.auth,
      payload: { csv: [header, ...rows].join('\n'), year: 2025, shift: 1, officialKey: true },
    });
    expect(json(res).saved.action).toBe('create');

    const explain = await ctx.generation.run(
      { plan: 'custom', tasks: [{ type: 'explain', setId: 'TG-2025-5Y-S1' }] },
      'test',
    );
    expect(explain.status).toBe('succeeded');
    const set = QuestionSetSchema.parse(
      json<{ sets: unknown[] }>(
        await ctx.app.inject({ method: 'POST', url: '/v1/sets/batch', payload: { ids: ['TG-2025-5Y-S1'] } }),
      ).sets[0],
    );
    expect(set.kind).toBe('pyq_paper');
    expect(set.exam).toBe('TG_LAWCET');
    expect(set.version).toBe(2);
    expect(set.questions.every((q) => q.explanation)).toBe(true);
    expect(set.questions.every((q) => q.reviewStatus === 'reviewed')).toBe(true);
    expect(set.questions.find((q) => q.topic === 'LEGAL_REASONING')?.passage?.id).toBe('TG-2025-5Y-S1-P1');

    const coverage = json<{ section: string; pyqQuestions: number }[]>(
      await ctx.app.inject({ url: '/admin/api/coverage', headers: ctx.auth }),
    );
    expect(coverage.find((c) => c.section === 'LAW_APTITUDE')!.pyqQuestions).toBe(3);
  });
});

describe('corrections', () => {
  it('fixing an answer key bumps the set version so phones re-download it', async () => {
    const before = QuestionSetSchema.parse(
      json<{ sets: unknown[] }>(
        await ctx.app.inject({ method: 'POST', url: '/v1/sets/batch', payload: { ids: ['TG-2025-5Y-S1'] } }),
      ).sets[0],
    );
    const q = before.questions[0];
    const newKey = q.correct === 'A' ? 'B' : 'A';
    const res = await ctx.app.inject({
      method: 'PATCH',
      url: `/admin/api/questions/${q.id}`,
      headers: ctx.auth,
      payload: { correct: newKey },
    });
    expect(json(res).action).toBe('update');
    const m = json<{ sets: { id: string; version: number }[] }>(await ctx.app.inject('/v1/manifest'));
    expect(m.sets.find((s) => s.id === before.id)!.version).toBe(before.version + 1);
  });

  it('retiring a set keeps it in the manifest as retired', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/admin/api/sets/TG-2025-5Y-S1/status',
      headers: ctx.auth,
      payload: { status: 'retired' },
    });
    expect(json(res).status).toBe('retired');
    const m = json<{ sets: { id: string; status: string }[] }>(await ctx.app.inject('/v1/manifest'));
    expect(m.sets.find((s) => s.id === 'TG-2025-5Y-S1')!.status).toBe('retired');
  });

  it('refuses to remove questions from an existing set', async () => {
    const set = json<{ set: { questions: unknown[] } & Record<string, unknown> }>(
      await ctx.app.inject({ url: '/admin/api/sets/TG-2099-5Y-S1', headers: ctx.auth }),
    ).set;
    const { meta: _m, ...rest } = set as Record<string, unknown>;
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/admin/api/content/import',
      headers: ctx.auth,
      payload: { sets: [{ ...rest, questions: [] }] },
    });
    // An empty set is skipped as "not reviewed"; the original questions stay.
    expect(json(res).sets[0].action).toBe('skipped');
  });
});

describe('settings and exam blueprint (no hardcoded schedule or pattern)', () => {
  it('edits what is generated and when, from the admin API', async () => {
    const current = json<{ settings: Record<string, any> }>(
      await ctx.app.inject({ url: '/admin/api/settings', headers: ctx.auth }),
    ).settings; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(current.daily.cards).toBe(5);
    expect(current.papers.days).toEqual(['SUN']);
    const next = {
      ...current,
      dailyTime: '06:45',
      daily: { ...current.daily, cards: 2, notes: 0, practiceSets: 1, questionsPerSet: 6 },
      papers: { days: ['MON'], perDay: 1 },
      // Free-tier sized calls: the paper is drafted and checked five questions at a time.
      content: {
        ...current.content,
        guidance: 'Focus on Telangana schemes this month.',
        questionsPerCall: 5,
      },
    };
    const res = await ctx.app.inject({
      method: 'PUT',
      url: '/admin/api/settings',
      headers: ctx.auth,
      payload: next,
    });
    expect(res.statusCode).toBe(200);
    // Monday 2026-11-30: one paper, two cards, one practice set, no notes.
    const r = await ctx.generation.run({ plan: 'daily', day: '2026-11-30' }, 'test');
    expect(r.status).toBe('succeeded');
    expect(r.stats.papers).toBe(1);
    expect(r.stats.cards).toBe(2);
    expect(r.stats.materials).toBe(0);
    expect(r.stats.questions).toBe(120 + 2 * 2 + 6);
    // At most 5 questions per call: at least 24 drafting and 24 checking calls for the paper alone.
    expect(r.stats.models?.['mock:offline']?.calls).toBeGreaterThanOrEqual(48);
  });

  it('rejects invalid settings', async () => {
    const res = await ctx.app.inject({
      method: 'PUT',
      url: '/admin/api/settings',
      headers: ctx.auth,
      payload: { enabled: true, dailyTime: '25:99' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('rejects an unknown time zone instead of breaking the scheduler', async () => {
    const current = json<{ settings: Record<string, unknown> }>(
      await ctx.app.inject({ url: '/admin/api/settings', headers: ctx.auth }),
    ).settings;
    const res = await ctx.app.inject({
      method: 'PUT',
      url: '/admin/api/settings',
      headers: ctx.auth,
      payload: { ...current, timezone: 'Asia/Kolkatta' },
    });
    expect(res.statusCode).toBe(400);
    expect(json(res).issues[0].path).toBe('timezone');
  });

  it('changes the paper pattern and topics, and phones receive them through sync', async () => {
    const { profile } = json<{ profile: Record<string, any> }>(
      await ctx.app.inject({ url: '/admin/api/exam-profile', headers: ctx.auth }),
    ); // eslint-disable-line @typescript-eslint/no-explicit-any
    const sections = profile.sections.map((s: { id: string; questionCount: number; topics: unknown[] }) =>
      s.id === 'GK_MA'
        ? {
            ...s,
            questionCount: 20,
            topics: [...s.topics, { id: 'TELANGANA_MOVEMENT', label: 'Telangana Movement', weight: 2 }],
          }
        : s,
    );
    const res = await ctx.app.inject({
      method: 'PUT',
      url: '/admin/api/exam-profile',
      headers: ctx.auth,
      payload: { ...profile, sections, durationMin: 80 },
    });
    expect(res.statusCode).toBe(200);
    const saved = json<{ action: string; version: number }>(res);
    expect(saved.action).toBe('update');

    const m = json<{
      examProfiles: {
        durationMin: number;
        version: number;
        sections: { id: string; questionCount: number; topics: { id: string }[] }[];
      }[];
    }>(await ctx.app.inject('/v1/manifest'));
    const synced = m.examProfiles[0];
    expect(synced.version).toBe(saved.version);
    expect(synced.durationMin).toBe(80);
    expect(
      synced.sections.find((s) => s.id === 'GK_MA')!.topics.some((t) => t.id === 'TELANGANA_MOVEMENT'),
    ).toBe(true);

    // The next paper follows the new pattern: 20 + 30 + 60 in 80 minutes, and the new topic is usable.
    const r = await ctx.generation.run(
      {
        plan: 'custom',
        tasks: [{ type: 'mock' }, { type: 'card', section: 'GK_MA', topic: 'TELANGANA_MOVEMENT' }],
      },
      'test',
    );
    expect(r.status).toBe('succeeded');
    const paperId = r.stats.published.find((id) => id.startsWith('AI-MOCK-'))!;
    const paper = QuestionSetSchema.parse(
      json<{ sets: unknown[] }>(
        await ctx.app.inject({ method: 'POST', url: '/v1/sets/batch', payload: { ids: [paperId] } }),
      ).sets[0],
    );
    expect(paper.questions.filter((q) => q.section === 'GK_MA')).toHaveLength(20);
    expect(paper.questions).toHaveLength(110);
    expect(paper.durationMin).toBe(80);
  });

  it('rejects a blueprint with duplicate topics or impossible passage counts', async () => {
    const { profile } = json<{ profile: Record<string, any> }>(
      await ctx.app.inject({ url: '/admin/api/exam-profile', headers: ctx.auth }),
    ); // eslint-disable-line @typescript-eslint/no-explicit-any
    const dupe = profile.sections.map((s: { id: string; topics: { id: string }[] }) =>
      s.id === 'LAW_APTITUDE' ? { ...s, topics: [...s.topics, s.topics[0]] } : s,
    );
    expect(
      (
        await ctx.app.inject({
          method: 'PUT',
          url: '/admin/api/exam-profile',
          headers: ctx.auth,
          payload: { ...profile, sections: dupe },
        })
      ).statusCode,
    ).toBe(400);
    const tooMany = profile.sections.map((s: { id: string; questionCount: number }) =>
      s.id === 'LAW_APTITUDE' ? { ...s, passageQuestions: s.questionCount + 1 } : s,
    );
    expect(
      (
        await ctx.app.inject({
          method: 'PUT',
          url: '/admin/api/exam-profile',
          headers: ctx.auth,
          payload: { ...profile, sections: tooMany },
        })
      ).statusCode,
    ).toBe(400);
  });
});
