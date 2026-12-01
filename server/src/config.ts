/**
 * Runtime configuration from environment variables, validated once at startup.
 * Every variable is documented in server/.env.example and docs/DEPLOYMENT.md.
 */
import { z } from 'zod';

import { isTimeZone } from './lib/time';

const bool = (fallback: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v.trim() === '' ? fallback : /^(1|true|yes|on)$/i.test(v.trim())));

const int = (fallback: number, min: number, max: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v.trim() === '' ? fallback : Number(v)))
    .pipe(z.number().int().min(min).max(max));

const list = (fallback: string[]) =>
  z
    .string()
    .optional()
    .transform((v) =>
      v === undefined || v.trim() === ''
        ? fallback
        : v
            .split(/[,\n]/)
            .map((s) => s.trim())
            .filter(Boolean),
    );

/** Public RSS feeds used to ground current-affairs questions in real, recent news. */
export const DEFAULT_NEWS_FEEDS = [
  'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3',
  'https://www.thehindu.com/news/national/feeder/default.rss',
  'https://www.thehindu.com/news/national/telangana/feeder/default.rss',
  'https://www.thehindu.com/news/international/feeder/default.rss',
  'https://www.thehindu.com/business/Economy/feeder/default.rss',
  'https://www.thehindu.com/sci-tech/science/feeder/default.rss',
  'https://www.thehindu.com/sport/feeder/default.rss',
  'https://indianexpress.com/section/india/feed/',
];

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: int(8080, 1, 65535),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  /**
   * Direct (non-pooled) connection to the same database, for migrations and the advisory locks
   * that keep runs apart: a transaction-mode pooler such as Neon's `-pooler` endpoint doesn't
   * keep session state. `neon env pull` writes it. Empty = use DATABASE_URL for everything.
   */
  DATABASE_URL_UNPOOLED: z.string().default(''),
  /** `true` forces TLS; `false` disables it; empty = auto (TLS for external Render hosts). */
  DATABASE_SSL: z.string().optional(),
  DATABASE_POOL_MAX: int(10, 1, 100),

  /** Bearer token for /admin. Required in production; at least 24 characters. */
  ADMIN_TOKEN: z.string().default(''),
  /** Comma-separated browser origins allowed by CORS. The mobile app does not need CORS. */
  CORS_ORIGINS: list([]),
  /** Public base URL of this service, used in logs and push payloads. */
  PUBLIC_URL: z.string().default(''),

  // ── Content generation: language models ──
  /** `mock` (development only) or `none` overrides the provider lists below. */
  LLM_PROVIDER: z.enum(['mock', 'none', '']).default(''),
  /** Providers that write content, in order of preference (the next is used if one fails). */
  LLM_WRITERS: list([]),
  /** Providers that independently check content. Default: a different provider from the writer. */
  LLM_CHECKERS: list([]),

  ANTHROPIC_API_KEY: z.string().default(''),
  ANTHROPIC_MODEL: z.string().default('claude-opus-5-5'),
  /** Claude model when Claude is the checker. Defaults to ANTHROPIC_MODEL. */
  ANTHROPIC_VERIFIER_MODEL: z.string().default(''),
  ANTHROPIC_EFFORT: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).default('high'),
  /** Server-side fallback when the model declines a request (Claude API only). */
  ANTHROPIC_FALLBACKS: bool(true),

  /** Google Gemini (aistudio.google.com → API key). */
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),

  /** Groq (console.groq.com → API keys). */
  GROQ_API_KEY: z.string().default(''),
  GROQ_MODEL: z.string().default('openai/gpt-oss-120b'),
  /** `schema` = strict JSON schema output; `object` = JSON mode (for models without schema support). */
  GROQ_JSON_MODE: z.enum(['schema', 'object']).default('schema'),

  /** OpenAI, or any OpenAI-compatible API (OpenRouter, DeepSeek, Together…) via OPENAI_BASE_URL. */
  OPENAI_API_KEY: z.string().default(''),
  OPENAI_MODEL: z.string().default('gpt-5-mini'),
  OPENAI_BASE_URL: z.string().default('https://api.openai.com/v1'),
  OPENAI_JSON_MODE: z.enum(['schema', 'object']).default('schema'),

  ALLOW_MOCK_LLM: bool(false),

  /** Publish content that passes every automatic check without waiting for a person. */
  CONTENT_AUTO_PUBLISH: bool(true),
  /** Write Telugu alongside English (the TG paper is bilingual). Roughly doubles output tokens. */
  GENERATE_TELUGU: bool(true),
  /** Topic practice sets per day (0 = none; the weekly paper and card quick checks still add questions). */
  SETS_PER_DAY: int(0, 0, 10),
  QUESTIONS_PER_SET: int(15, 5, 40),
  /** Concept cards per day, each with two quick-check questions. */
  CARDS_PER_DAY: int(5, 0, 10),
  /** Study notes per day. */
  MATERIALS_PER_DAY: int(1, 0, 5),
  /** Day for the weekly full TG LAWCET model paper (SUN…SAT), or `OFF`. */
  WEEKLY_MOCK_DAY: z
    .string()
    .default('SUN')
    .transform((v) => v.trim().toUpperCase())
    .pipe(z.enum(['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'OFF'])),
  /**
   * Most questions drafted, checked or explained in one model call (0 = no limit). Small
   * batches keep each request inside free-tier token limits (Groq: 8,000 tokens per minute).
   */
  QUESTIONS_PER_CALL: int(0, 0, 40),
  /** Fraction of generated questions that must pass verification for a set to be kept. */
  MIN_VERIFIED_RATIO: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : 0.6))
    .pipe(z.number().min(0.1).max(1)),

  /**
   * First-boot values for the settings below. After the first save on the admin page
   * (Settings tab) the database copy wins; see src/settings.ts.
   */
  /** Run the daily plan inside the web process (in addition to any external trigger). */
  ENABLE_INTERNAL_SCHEDULER: bool(true),
  /** First-boot daily run time (HH:MM in GENERATION_TIMEZONE); then edited on the admin page. */
  GENERATION_TIME: z
    .string()
    .regex(/^\d{1,2}:\d{2}$/, 'Use HH:MM')
    .default('05:10'),
  GENERATION_TIMEZONE: z
    .string()
    .default('Asia/Kolkata')
    .refine(isTimeZone, 'Unknown time zone (use an IANA name such as Asia/Kolkata)'),

  NEWS_FEEDS: list(DEFAULT_NEWS_FEEDS),
  NEWS_MAX_AGE_DAYS: int(10, 1, 60),

  // ── Push notifications (Expo) ──
  PUSH_ENABLED: bool(true),
  /** Optional: required only if "Enhanced push security" is on in your Expo project. */
  EXPO_ACCESS_TOKEN: z.string().default(''),
});

export type Env = z.infer<typeof EnvSchema>;

export const PROVIDERS = ['anthropic', 'gemini', 'groq', 'openai'] as const;
export type ProviderId = (typeof PROVIDERS)[number] | 'mock';

export interface Config extends Env {
  isProduction: boolean;
  /** Providers that write, in order (empty = generation paused). */
  writers: ProviderId[];
  /** Providers that check, in order. */
  checkers: ProviderId[];
  verifierModel: string;
  databaseSsl: boolean;
  /** Configuration problems worth logging at startup. */
  warnings: string[];
}

/** Writers prefer the strongest configured model; checkers prefer a different provider. */
const DEFAULT_WRITER_ORDER: ProviderId[] = ['anthropic', 'gemini', 'openai', 'groq'];
const DEFAULT_CHECKER_ORDER: ProviderId[] = ['gemini', 'anthropic', 'openai', 'groq'];

function resolveProviders(env: Env, warnings: string[]): { writers: ProviderId[]; checkers: ProviderId[] } {
  if (env.LLM_PROVIDER === 'mock') return { writers: ['mock'], checkers: ['mock'] };
  if (env.LLM_PROVIDER === 'none') return { writers: [], checkers: [] };
  const keys: Record<string, string> = {
    anthropic: env.ANTHROPIC_API_KEY,
    gemini: env.GEMINI_API_KEY,
    groq: env.GROQ_API_KEY,
    openai: env.OPENAI_API_KEY,
  };
  const pick = (requested: string[], fallback: ProviderId[], label: string): ProviderId[] => {
    const list = requested.length ? requested.map((p) => p.toLowerCase()) : fallback;
    const out: ProviderId[] = [];
    for (const p of list) {
      if (p === 'mock') {
        out.push('mock');
      } else if (!(PROVIDERS as readonly string[]).includes(p)) {
        warnings.push(`${label}: unknown provider "${p}" ignored (use ${PROVIDERS.join(', ')})`);
      } else if (!keys[p]) {
        if (requested.length) warnings.push(`${label}: "${p}" has no API key and is skipped`);
      } else if (!out.includes(p as ProviderId)) {
        out.push(p as ProviderId);
      }
    }
    return out;
  };
  const writers = pick(env.LLM_WRITERS, DEFAULT_WRITER_ORDER, 'LLM_WRITERS');
  let checkers = pick(env.LLM_CHECKERS, DEFAULT_CHECKER_ORDER, 'LLM_CHECKERS');
  // An independent check is stronger from a different model: lead with one that isn't the writer.
  if (!env.LLM_CHECKERS.length && writers.length && checkers.length > 1 && checkers[0] === writers[0]) {
    checkers = [...checkers.slice(1), checkers[0]];
  }
  if (!checkers.length) checkers = writers;
  return { writers, checkers };
}

/** Neon's PgBouncer endpoints carry `-pooler` in the hostname. */
function isPooled(url: string): boolean {
  try {
    return new URL(url).hostname.includes('-pooler');
  } catch {
    return false;
  }
}

function resolveSsl(url: string, flag: string | undefined): boolean {
  if (flag && /^(1|true|yes|require)$/i.test(flag)) return true;
  if (flag && /^(0|false|no|disable)$/i.test(flag)) return false;
  try {
    const host = new URL(url).hostname;
    // Render's internal hostnames have no dots; external ones need TLS.
    return host.endsWith('.render.com') || /sslmode=require/.test(url);
  } catch {
    return false;
  }
}

export function loadConfig(source: NodeJS.ProcessEnv = process.env): Config {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid configuration:\n${lines.join('\n')}`);
  }
  const env = parsed.data;
  const isProduction = env.NODE_ENV === 'production';

  if (isProduction && env.ADMIN_TOKEN.length < 24) {
    throw new Error('ADMIN_TOKEN must be set to a random string of at least 24 characters in production.');
  }

  const warnings: string[] = [];
  if (!env.DATABASE_URL_UNPOOLED && isPooled(env.DATABASE_URL)) {
    warnings.push(
      'DATABASE_URL is a pooled ("-pooler") connection and DATABASE_URL_UNPOOLED is not set: migrations and ' +
        'the generation lock need a direct connection. Set DATABASE_URL_UNPOOLED to the direct connection string.',
    );
  }
  const { writers, checkers } = resolveProviders(env, warnings);
  if ([...writers, ...checkers].includes('mock') && isProduction && !env.ALLOW_MOCK_LLM) {
    throw new Error('The mock model is for development. Set ALLOW_MOCK_LLM=true to use it in production.');
  }

  return {
    ...env,
    isProduction,
    writers,
    checkers,
    warnings,
    verifierModel: env.ANTHROPIC_VERIFIER_MODEL || env.ANTHROPIC_MODEL,
    databaseSsl: resolveSsl(env.DATABASE_URL, env.DATABASE_SSL),
  };
}
