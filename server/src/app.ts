/** Builds the HTTP server. Kept separate from index.ts so tests can run it in-process. */
import compress from '@fastify/compress';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import type { Logger } from 'pino';
import { ZodError } from 'zod';

import { ADMIN_CSS, ADMIN_HTML, ADMIN_ICON, ADMIN_JS, ADMIN_MANIFEST } from './admin/page';
import type { Config } from './config';
import type { Database } from './db/client';
import type { GenerationService } from './generation/service';
import { HttpError } from './lib/errors';
import type { PushService } from './push/expo';
import type { Scheduler } from './scheduler';
import { adminRoutes } from './routes/admin';
import { publicRoutes } from './routes/public';

export const SERVER_VERSION = '1.2.1';

export interface AppDeps {
  config: Config;
  database: Database;
  generation: GenerationService;
  push: PushService;
  logger: Logger;
  scheduler?: Scheduler;
}

export async function buildApp(deps: AppDeps) {
  const { config, database } = deps;
  const app = Fastify({
    loggerInstance: deps.logger,
    // Render (and most hosts) terminate TLS in a proxy: trust X-Forwarded-For for client IPs.
    trustProxy: true,
    bodyLimit: 2 * 1024 * 1024,
    requestIdHeader: 'x-request-id',
  });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'same-site' },
  });
  // The mobile app makes native requests and needs no CORS; browsers only if configured.
  await app.register(cors, { origin: config.CORS_ORIGINS.length ? config.CORS_ORIGINS : false });
  await app.register(compress, { global: true, threshold: 1024 });
  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: '1 minute',
    // Never rate-limit the platform's health checks: a 429 there would restart the service.
    allowList: (req) => req.url === '/health' || req.url === '/health/ready',
  });

  app.setErrorHandler((error, req, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: 'bad_request',
        message: 'Invalid request',
        issues: error.issues.slice(0, 20).map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }
    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({ error: error.code, message: error.message });
    }
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) {
      // Fastify's own client errors (bad JSON, body too large, rate limited).
      return reply.code(status).send({ error: 'request_error', message: (error as Error).message });
    }
    req.log.error({ err: error }, 'Unhandled error');
    return reply.code(500).send({ error: 'internal', message: 'Something went wrong on the server' });
  });

  app.setNotFoundHandler((req, reply) =>
    reply.code(404).send({ error: 'not_found', message: `No route ${req.method} ${req.url}` }),
  );

  app.get('/', async () => ({
    service: 'LawPrep API',
    exam: 'TG LAWCET (5-year LL.B.)',
    version: SERVER_VERSION,
    docs: '/admin for the admin page; /v1/manifest for the app',
  }));

  // Admin page (static; it talks to /admin/api with the token the admin enters).
  app.get('/admin', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').header('Cache-Control', 'no-store').send(ADMIN_HTML),
  );
  app.get('/admin/app.js', async (_req, reply) =>
    reply.type('application/javascript; charset=utf-8').send(ADMIN_JS),
  );
  app.get('/admin/app.css', async (_req, reply) => reply.type('text/css; charset=utf-8').send(ADMIN_CSS));
  // Lets the admin page be installed on a phone's home screen like an app.
  app.get('/admin/manifest.webmanifest', async (_req, reply) =>
    reply.type('application/manifest+json; charset=utf-8').send(ADMIN_MANIFEST),
  );
  app.get('/admin/icon.svg', async (_req, reply) => reply.type('image/svg+xml').send(ADMIN_ICON));

  await app.register(publicRoutes, { db: database.db, version: SERVER_VERSION });
  await app.register(
    async (scope) =>
      adminRoutes(scope, {
        db: database.db,
        config,
        generation: deps.generation,
        push: deps.push,
        scheduler: deps.scheduler,
      }),
    { prefix: '/admin/api' },
  );

  return app;
}
