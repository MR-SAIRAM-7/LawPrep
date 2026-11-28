/**
 * The public API the app uses. Read-only content plus two small write endpoints
 * (problem reports and push-token registration), both rate-limited and size-limited.
 * No accounts and no personal data.
 */
import type { FastifyInstance } from 'fastify';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

import { manifest, visibleCardsByIds, visibleMaterialsByIds, visibleSetsByIds } from '../content/repo';
import type { Db } from '../db/client';
import { contentReports, devices, REPORT_REASONS } from '../db/schema';
import { notFound } from '../lib/errors';
import { EXPO_TOKEN_PATTERN } from '../push/expo';

const IdList = z.object({ ids: z.array(z.string().min(1).max(80)).min(1).max(50) });

const ReportBody = z.object({
  questionId: z.string().trim().min(1).max(80),
  reason: z.enum(REPORT_REASONS),
  note: z.string().trim().max(500).optional(),
  appVersion: z.string().trim().max(32).optional(),
});

const DeviceBody = z.object({
  token: z.string().trim().regex(EXPO_TOKEN_PATTERN, 'Not an Expo push token'),
  platform: z.enum(['android', 'ios']),
  appVersion: z.string().trim().max(32).optional(),
});

export async function publicRoutes(app: FastifyInstance, opts: { db: Db; version: string }) {
  const { db } = opts;

  app.get('/health', async () => ({ ok: true, service: 'lawprep-api', version: opts.version }));

  app.get('/health/ready', async (_req, reply) => {
    try {
      await db.execute(sql`select 1`);
      return { ok: true, database: 'up' };
    } catch {
      return reply.code(503).send({ ok: false, database: 'down' });
    }
  });

  app.get('/v1/manifest', async (_req, reply) => {
    reply.header('Cache-Control', 'no-cache');
    return manifest(db);
  });

  app.post('/v1/sets/batch', async (req) => {
    const { ids } = IdList.parse(req.body);
    return { sets: await visibleSetsByIds(db, ids) };
  });

  app.get<{ Params: { id: string } }>('/v1/sets/:id', async (req) => {
    const [set] = await visibleSetsByIds(db, [req.params.id]);
    if (!set) throw notFound('Set');
    return { set };
  });

  app.post('/v1/cards/batch', async (req) => {
    const { ids } = IdList.parse(req.body);
    return { cards: await visibleCardsByIds(db, ids) };
  });

  app.post('/v1/materials/batch', async (req) => {
    const { ids } = IdList.parse(req.body);
    return { materials: await visibleMaterialsByIds(db, ids) };
  });

  app.post(
    '/v1/reports',
    { config: { rateLimit: { max: 30, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const body = ReportBody.parse(req.body);
      await db.insert(contentReports).values({
        questionId: body.questionId,
        reason: body.reason,
        note: body.note || null,
        appVersion: body.appVersion || null,
      });
      return reply.code(201).send({ ok: true });
    },
  );

  app.post('/v1/devices', { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } }, async (req) => {
    const body = DeviceBody.parse(req.body);
    const row = {
      token: body.token,
      platform: body.platform,
      appVersion: body.appVersion ?? null,
      enabled: 1,
      lastSeenAt: new Date(),
    };
    await db.insert(devices).values(row).onConflictDoUpdate({ target: devices.token, set: row });
    return { ok: true };
  });

  app.post(
    '/v1/devices/unregister',
    { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } },
    async (req) => {
      const { token } = DeviceBody.pick({ token: true }).parse(req.body);
      await db
        .update(devices)
        .set({ enabled: 0 })
        .where(sql`${devices.token} = ${token}`);
      return { ok: true };
    },
  );
}
