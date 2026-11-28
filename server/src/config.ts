/**
 * Runtime configuration from environment variables, validated once at startup.
 * Every variable is documented in server/.env.example and docs/DEPLOYMENT.md.
 */
import { z } from 'zod';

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
  /** `true` forces TLS; `false` disables it; empty = auto (TLS for external Render hosts). */
  DATABASE_SSL: z.string().optional(),
  DATABASE_POOL_MAX: int(10, 1, 100),

  /** Bearer token for /admin. Required in production; at least 24 characters. */
  ADMIN_TOKEN: z.string().default(''),
  /** Comma-separated browser origins allowed by CORS. The mobile app does not need CORS. */
  CORS_ORIGINS: list([]),
  /** Public base URL of this service, used in logs and push payloads. */
  PUBLIC_URL: z.string().default(''),

  // ── Content generation ──
  /** `anthropic` (default when ANTHROPIC_API_KEY is set), `mock` (development only) or `none`. */
  LLM_PROVIDER: z.enum(['anthropic', 'mock', 'none', '']).default(''),
  ANTHROPIC_API_KEY: z.string().default(''),
  ANTHROPIC_MODEL: z.string().default('claude-opus-5-5'),
  /** Model for the independent answer check. Defaults to ANTHROPIC_MODEL. */
  ANTHROPIC_VERIFIER_MODEL: z.string().default(''),
  ANTHROPIC_EFFORT: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).default('high'),
  /** Server-side fallback when the model declines a request (Claude API only). */
  ANTHROPIC_FALLBACKS: bool(true),
  ALLOW_MOCK_LLM: bool(false),

  /** Publish content that passes every automatic check without waiting for a person. */
  CONTENT_AUTO_PUBLISH: bool(true),
  /** Write Telugu alongside English (the TG paper is bilingual). Roughly doubles output tokens. */
  GENERATE_TELUGU: bool(true),
  SETS_PER_DAY: int(2, 0, 10),
  QUESTIONS_PER_SET: int(15, 5, 40),
  CARDS_PER_DAY: int(2, 0, 10),
  MATERIALS_PER_DAY: int(1, 0, 5),
  /** Day for the weekly full mock (SUN…SAT), or `OFF`. */
  WEEKLY_MOCK_DAY: z
    .string()
    .default('SUN')
    .transform((v) => v.trim().toUpperCase())
    .pipe(z.enum(['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'OFF'])),
  /** Fraction of generated questions that must pass verification for a set to be kept. */
  MIN_VERIFIED_RATIO: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : 0.6))
    .pipe(z.number().min(0.1).max(1)),

  /** Run the daily plan inside the web process (in addition to any external trigger). */
  ENABLE_INTERNAL_SCHEDULER: bool(true),
  /** Cron expression in GENERATION_TIMEZONE. Default: 05:10 every day. */
  GENERATION_CRON: z.string().default('10 5 * * *'),
  GENERATION_TIMEZONE: z.string().default('Asia/Kolkata'),

  NEWS_FEEDS: list(DEFAULT_NEWS_FEEDS),
  NEWS_MAX_AGE_DAYS: int(10, 1, 60),

  // ── Push notifications (Expo) ──
  PUSH_ENABLED: bool(true),
  /** Optional: required only if "Enhanced push security" is on in your Expo project. */
  EXPO_ACCESS_TOKEN: z.string().default(''),
});

export type Env = z.infer<typeof EnvSchema>;

export interface Config extends Env {
  isProduction: boolean;
  llmProvider: 'anthropic' | 'mock' | 'none';
  verifierModel: string;
  databaseSsl: boolean;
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

  let llmProvider: Config['llmProvider'] =
    env.LLM_PROVIDER || (env.ANTHROPIC_API_KEY ? 'anthropic' : 'none');
  if (llmProvider === 'anthropic' && !env.ANTHROPIC_API_KEY) llmProvider = 'none';
  if (llmProvider === 'mock' && isProduction && !env.ALLOW_MOCK_LLM) {
    throw new Error('LLM_PROVIDER=mock is for development. Set ALLOW_MOCK_LLM=true to use it in production.');
  }

  return {
    ...env,
    isProduction,
    llmProvider,
    verifierModel: env.ANTHROPIC_VERIFIER_MODEL || env.ANTHROPIC_MODEL,
    databaseSsl: resolveSsl(env.DATABASE_URL, env.DATABASE_SSL),
  };
}
