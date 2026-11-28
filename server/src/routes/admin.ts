/**
 * Admin API (Bearer ADMIN_TOKEN). Used by the admin page at /admin, the content tools
 * (`npm run content:upload`) and scheduled triggers (GitHub Actions).
 */
import { timingSafeEqual } from 'node:crypto';

import { count, desc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { PROVIDERS, type Config } from '../config';
import { getExamProfile, refreshTaxonomy } from '../content/bootstrap';
import { ImportBodySchema, importBundle } from '../content/importBundle';
import { importPyq, PyqImportSchema } from '../content/pyqImport';
import {
  docTable,
  getSet,
  listDocs,
  listSets,
  pyqTopicCounts,
  saveCard,
  saveExamProfile,
  saveMaterial,
  saveSet,
  setDocStatus,
  setSetStatus,
  topicCoverage,
  type DocKind,
} from '../content/repo';
import {
  ExamProfileSchema,
  LocalizedTextSchema,
  OptionKeySchema,
  SECTIONS,
  SectionSchema,
  topicLabel,
  TopicSchema,
  type ConceptCard,
  type StudyMaterial,
} from '../content/shared';
import type { Db } from '../db/client';
import { announcements, contentReports, devices, newsItems, questions, questionSets } from '../db/schema';
import { topicWeights } from '../generation/blueprint';
import { getRun, listRuns } from '../generation/runs';
import type { GenerationService } from '../generation/service';
import { HttpError, notFound } from '../lib/errors';
import { isDayKey } from '../lib/time';
import type { PushService } from '../push/expo';
import type { Scheduler } from '../scheduler';
import { availableProviders, defaultSettings, GenerationSettingsSchema, saveSettings } from '../settings';

const Status = z.enum(['draft', 'published', 'retired']);
const Origin = z.enum(['authored', 'ai']);
const Paging = z.object({
  status: Status.optional(),
  origin: Origin.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

const CustomTaskSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('set'),
    section: SectionSchema,
    topic: TopicSchema.optional(),
    count: z.number().int().min(5).max(40).optional(),
  }),
  z.object({ type: z.literal('card'), section: SectionSchema, topic: TopicSchema.optional() }),
  z.object({ type: z.literal('material'), section: SectionSchema, topic: TopicSchema.optional() }),
  z.object({ type: z.literal('mock') }),
  z.object({ type: z.literal('explain'), setId: z.string().min(1).max(80) }),
]);

const GenerateBody = z.discriminatedUnion('plan', [
  z.object({
    plan: z.literal('daily'),
    day: z.string().refine(isDayKey, 'Use YYYY-MM-DD').optional(),
  }),
  z.object({ plan: z.literal('custom'), tasks: z.array(CustomTaskSchema).min(1).max(20) }),
]);

const QuestionPatch = z
  .object({
    correct: OptionKeySchema.optional(),
    question: LocalizedTextSchema.optional(),
    explanation: LocalizedTextSchema.optional(),
    options: z
      .array(z.object({ key: OptionKeySchema, text: LocalizedTextSchema }))
      .min(2)
      .max(5)
      .optional(),
    lawVersionNote: z.string().max(500).nullable().optional(),
    markReviewed: z.boolean().optional(),
  })
  .refine((p) => Object.keys(p).length > 0, 'Nothing to change');

const AnnouncementBody = z.object({
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().max(500).optional(),
  link: z.url().max(300).optional(),
  publishAt: z.iso.datetime({ offset: true }).optional(),
  expiresAt: z.iso.datetime({ offset: true }).optional(),
});

function tokenMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function adminRoutes(
  app: FastifyInstance,
  opts: { db: Db; config: Config; generation: GenerationService; push: PushService; scheduler?: Scheduler },
) {
  const { db, config, generation, push, scheduler } = opts;

  app.addHook('onRequest', async (req: FastifyRequest) => {
    if (!config.ADMIN_TOKEN) {
      throw new HttpError(503, 'Admin API is disabled: set ADMIN_TOKEN on the server', 'admin_disabled');
    }
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token || !tokenMatches(token, config.ADMIN_TOKEN)) {
      throw new HttpError(401, 'Invalid or missing admin token', 'unauthorized');
    }
  });

  // ── Overview ──
  app.get('/overview', async () => {
    const [setCounts, questionCounts, reports, deviceCount, news, runs] = await Promise.all([
      db
        .select({
          kind: questionSets.kind,
          status: questionSets.status,
          origin: questionSets.origin,
          n: count(),
        })
        .from(questionSets)
        .groupBy(questionSets.kind, questionSets.status, questionSets.origin),
      db
        .select({ section: questions.section, n: count() })
        .from(questions)
        .innerJoin(questionSets, eq(questionSets.id, questions.setId))
        .where(eq(questionSets.status, 'published'))
        .groupBy(questions.section),
      db.select({ n: count() }).from(contentReports).where(eq(contentReports.status, 'open')),
      db.select({ n: count() }).from(devices).where(eq(devices.enabled, 1)),
      db.select({ n: count() }).from(newsItems),
      listRuns(db, 5),
    ]);
    const docs = async (kind: DocKind) => {
      const t = docTable(kind);
      return db
        .select({ status: t.status, origin: t.origin, n: count() })
        .from(t)
        .groupBy(t.status, t.origin);
    };
    const settings = await generation.settings();
    const models = generation.models(settings);
    const profile = await getExamProfile(db);
    return {
      exam: profile?.name ?? 'No exam profile yet',
      generation: {
        writer: models.writer?.label ?? null,
        checker: models.checker?.label ?? null,
        missingKeys: models.missingKeys,
        enabled: settings.enabled,
        dailyTime: settings.dailyTime,
        timezone: settings.timezone,
        nextRun: scheduler?.next()?.toISOString() ?? null,
        daily: settings.daily,
        papers: settings.papers,
        autoPublish: settings.content.autoPublish,
        telugu: settings.content.telugu,
        running: generation.running,
      },
      sets: setCounts,
      publishedQuestionsBySection: questionCounts,
      cards: await docs('cards'),
      materials: await docs('materials'),
      openReports: reports[0]?.n ?? 0,
      devices: deviceCount[0]?.n ?? 0,
      newsItems: news[0]?.n ?? 0,
      recentRuns: runs,
    };
  });

  /** Content per topic against the TG LAWCET mix (from PYQs when available). */
  app.get('/coverage', async () => {
    const [coverage, pyq, profile] = await Promise.all([
      topicCoverage(db),
      pyqTopicCounts(db),
      getExamProfile(db),
    ]);
    return SECTIONS.map((section) => {
      const w = topicWeights(section, pyq, profile ?? undefined);
      return {
        section,
        weightSource: w.source,
        pyqQuestions: w.pyqCount,
        topics: [...w.weights.entries()].map(([topic, weight]) => ({
          topic,
          label: topicLabel(topic),
          weight: Math.round(weight * 1000) / 1000,
          pyq: pyq.get(topic) ?? 0,
          questions: coverage.get(topic)?.questions ?? 0,
          cards: coverage.get(topic)?.cards ?? 0,
          materials: coverage.get(topic)?.materials ?? 0,
        })),
      };
    });
  });

  // ── Generation ──
  app.post('/generate', async (req, reply) => {
    const body = GenerateBody.parse(req.body);
    const { runId } = await generation.start(body, 'admin');
    return reply.code(202).send({ runId });
  });

  app.get('/runs', async (req) => {
    const { limit } = z
      .object({ limit: z.coerce.number().int().min(1).max(100).default(30) })
      .parse(req.query);
    return { runs: await listRuns(db, limit) };
  });

  app.get<{ Params: { id: string } }>('/runs/:id', async (req) => {
    if (!z.uuid().safeParse(req.params.id).success) throw notFound('Run');
    const run = await getRun(db, req.params.id);
    if (!run) throw notFound('Run');
    return { run };
  });

  app.post('/news/refresh', async () => generation.refreshNews());

  // ── Settings (what to generate, when, with which models) ──
  app.get('/settings', async () => ({
    settings: await generation.settings(),
    defaults: defaultSettings(config),
    providers: PROVIDERS,
    available: availableProviders(config),
  }));

  app.put('/settings', async (req) => {
    const saved = await saveSettings(db, GenerationSettingsSchema.parse(req.body));
    await scheduler?.reschedule();
    const models = generation.models(saved);
    return {
      settings: saved,
      writer: models.writer?.label ?? null,
      checker: models.checker?.label ?? null,
      missingKeys: models.missingKeys,
      nextRun: scheduler?.next()?.toISOString() ?? null,
    };
  });

  // ── Exam blueprint (pattern, topics, weights): synced to the app ──
  app.get('/exam-profile', async () => {
    const profile = await getExamProfile(db);
    if (!profile) throw notFound('Exam profile');
    return { profile };
  });

  app.put('/exam-profile', async (req) => {
    const profile = ExamProfileSchema.parse(req.body);
    const ids = profile.sections.flatMap((s) => s.topics.map((t) => t.id));
    if (new Set(ids).size !== ids.length)
      throw new HttpError(400, 'Each topic tag can appear only once', 'bad_request');
    if (new Set(profile.sections.map((s) => s.id)).size !== profile.sections.length) {
      throw new HttpError(400, 'Each part can appear only once', 'bad_request');
    }
    for (const s of profile.sections) {
      if (s.passageQuestions > s.questionCount) {
        throw new HttpError(400, `${s.id}: passage questions exceed the part's questions`, 'bad_request');
      }
    }
    const saved = await saveExamProfile(db, profile);
    await refreshTaxonomy(db);
    return { ...saved, profile: await getExamProfile(db) };
  });

  app.get('/news', async () => ({
    items: await db.select().from(newsItems).orderBy(desc(newsItems.publishedAt)).limit(50),
  }));

  // ── Sets and questions ──
  app.get('/sets', async (req) => listSets(db, Paging.parse(req.query)));

  app.get<{ Params: { id: string } }>('/sets/:id', async (req) => {
    const set = await getSet(db, req.params.id);
    if (!set) throw notFound('Set');
    return { set };
  });

  app.post<{ Params: { id: string } }>('/sets/:id/status', async (req) => {
    const { status } = z.object({ status: Status }).parse(req.body);
    const res = await setSetStatus(
      db,
      req.params.id,
      status,
      status === 'published' ? new Date() : undefined,
    );
    if (!res) throw notFound('Set');
    return res;
  });

  /** A person has checked the set: mark its questions reviewed and publish it. */
  app.post<{ Params: { id: string } }>('/sets/:id/approve', async (req) => {
    const found = await getSet(db, req.params.id);
    if (!found) throw notFound('Set');
    const { meta, ...set } = found;
    return saveSet(
      db,
      {
        ...set,
        status: 'published',
        questions: set.questions.map((q) => ({
          ...q,
          reviewStatus: q.reviewStatus === 'ai_verified' ? 'reviewed' : q.reviewStatus,
        })),
      },
      { origin: meta.origin },
    );
  });

  /** Fix a question (e.g. a wrong key). The set's version is bumped, so phones update. */
  app.patch<{ Params: { id: string } }>('/questions/:id', async (req) => {
    const patch = QuestionPatch.parse(req.body);
    const [row] = await db
      .select({ setId: questions.setId })
      .from(questions)
      .where(eq(questions.id, req.params.id));
    if (!row) throw notFound('Question');
    const found = await getSet(db, row.setId);
    if (!found) throw notFound('Set');
    const { meta, ...set } = found;
    const next = {
      ...set,
      questions: set.questions.map((q) =>
        q.id !== req.params.id
          ? q
          : {
              ...q,
              ...(patch.correct ? { correct: patch.correct } : {}),
              ...(patch.question ? { question: patch.question } : {}),
              ...(patch.explanation ? { explanation: patch.explanation } : {}),
              ...(patch.options ? { options: patch.options } : {}),
              ...(patch.lawVersionNote !== undefined
                ? { lawVersionNote: patch.lawVersionNote ?? undefined }
                : {}),
              ...(patch.markReviewed ? { reviewStatus: 'reviewed' as const } : {}),
            },
      ),
    };
    return saveSet(db, next, { origin: meta.origin });
  });

  // ── Cards and materials ──
  for (const kind of ['cards', 'materials'] as const) {
    app.get(`/${kind}`, async (req) => listDocs(db, kind, Paging.parse(req.query)));

    app.get<{ Params: { id: string } }>(`/${kind}/:id`, async (req) => {
      const t = docTable(kind);
      const [row] = await db.select().from(t).where(eq(t.id, req.params.id));
      if (!row) throw notFound(kind === 'cards' ? 'Card' : 'Material');
      return { item: { ...row.data, version: row.version }, status: row.status, origin: row.origin };
    });

    app.post<{ Params: { id: string } }>(`/${kind}/:id/status`, async (req) => {
      const { status } = z.object({ status: Status }).parse(req.body);
      const res = await setDocStatus(db, kind, req.params.id, status);
      if (!res) throw notFound(kind === 'cards' ? 'Card' : 'Material');
      return res;
    });

    app.post<{ Params: { id: string } }>(`/${kind}/:id/approve`, async (req) => {
      const t = docTable(kind);
      const [row] = await db.select().from(t).where(eq(t.id, req.params.id));
      if (!row) throw notFound(kind === 'cards' ? 'Card' : 'Material');
      const data = { ...row.data, reviewStatus: 'reviewed' as const };
      return kind === 'cards'
        ? saveCard(db, data as ConceptCard, { origin: row.origin, status: 'published' })
        : saveMaterial(db, data as unknown as StudyMaterial, { origin: row.origin, status: 'published' });
    });
  }

  // ── Reports ──
  app.get('/reports', async (req) => {
    const { status } = z
      .object({ status: z.enum(['open', 'resolved', 'dismissed']).default('open') })
      .parse(req.query);
    const rows = await db
      .select({
        id: contentReports.id,
        questionId: contentReports.questionId,
        reason: contentReports.reason,
        note: contentReports.note,
        appVersion: contentReports.appVersion,
        status: contentReports.status,
        createdAt: contentReports.createdAt,
        setId: questions.setId,
        question: questions.question,
      })
      .from(contentReports)
      .leftJoin(questions, eq(questions.id, contentReports.questionId))
      .where(eq(contentReports.status, status))
      .orderBy(desc(contentReports.createdAt))
      .limit(200);
    return { reports: rows };
  });

  app.post<{ Params: { id: string } }>('/reports/:id/status', async (req) => {
    const { status } = z.object({ status: z.enum(['open', 'resolved', 'dismissed']) }).parse(req.body);
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw notFound('Report');
    const res = await db
      .update(contentReports)
      .set({ status, resolvedAt: status === 'open' ? null : new Date() })
      .where(eq(contentReports.id, id))
      .returning({ id: contentReports.id, status: contentReports.status });
    if (!res[0]) throw notFound('Report');
    return res[0];
  });

  // ── Announcements ──
  app.get('/announcements', async () => ({
    announcements: await db.select().from(announcements).orderBy(desc(announcements.publishAt)).limit(50),
  }));

  app.post('/announcements', async (req, reply) => {
    const body = AnnouncementBody.parse(req.body);
    const [row] = await db
      .insert(announcements)
      .values({
        title: body.title,
        body: body.body ?? null,
        link: body.link ?? null,
        publishAt: body.publishAt ? new Date(body.publishAt) : new Date(),
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
      })
      .returning();
    return reply.code(201).send({ announcement: row });
  });

  app.delete<{ Params: { id: string } }>('/announcements/:id', async (req) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw notFound('Announcement');
    const res = await db
      .delete(announcements)
      .where(eq(announcements.id, id))
      .returning({ id: announcements.id });
    if (!res[0]) throw notFound('Announcement');
    return { ok: true };
  });

  // ── Imports ──
  app.post('/content/import', { bodyLimit: 20 * 1024 * 1024 }, async (req) => {
    const { dryRun } = z.object({ dryRun: z.stringbool().default(false) }).parse(req.query);
    return importBundle(db, ImportBodySchema.parse(req.body), { dryRun });
  });

  app.post('/pyq/import', { bodyLimit: 5 * 1024 * 1024 }, async (req, reply) => {
    const result = await importPyq(db, PyqImportSchema.parse(req.body));
    return reply.code(result.errors.length ? 422 : 200).send(result);
  });

  // ── Push ──
  app.post('/push/test', async () =>
    push.broadcast({
      title: 'LawPrep test notification',
      body: 'Push notifications are working.',
      data: { type: 'test' },
    }),
  );

  app.get('/devices', async () => ({
    devices: await db
      .select({
        platform: devices.platform,
        appVersion: devices.appVersion,
        enabled: devices.enabled,
        lastSeenAt: devices.lastSeenAt,
        token: sql<string>`left(${devices.token}, 22) || '…'`,
      })
      .from(devices)
      .orderBy(desc(devices.lastSeenAt))
      .limit(100),
  }));
}
