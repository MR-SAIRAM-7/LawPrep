/**
 * Runtime settings for content generation, stored in the database and edited on the admin
 * page (Settings tab). Nothing about what is generated, when, or by which model is fixed in
 * code: environment variables only provide the first values, before anyone saves the page.
 * API keys are the exception — they are secrets and stay in environment variables.
 */
import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { PROVIDERS, type Config, type ProviderId } from './config';
import type { Db } from './db/client';
import { appSettings } from './db/schema';
import { isTimeZone } from './lib/time';

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
export type WeekdayCode = (typeof WEEKDAYS)[number];

const Provider = z.enum([...PROVIDERS, 'mock']);

export const GenerationSettingsSchema = z.object({
  /** Run the plan automatically every day at `dailyTime`. Manual runs work either way. */
  enabled: z.boolean(),
  dailyTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)'),
  /** An unknown zone would stop the scheduler and every run, so it is rejected on save. */
  timezone: z
    .string()
    .trim()
    .min(1)
    .refine(isTimeZone, 'Unknown time zone (use an IANA name such as Asia/Kolkata)'),
  daily: z.object({
    /** Concept cards per day (each with two quick-check questions). */
    cards: z.number().int().min(0).max(20),
    /** Study notes per day. */
    notes: z.number().int().min(0).max(10),
    /** Topic practice sets per day. */
    practiceSets: z.number().int().min(0).max(10),
    questionsPerSet: z.number().int().min(5).max(40),
  }),
  papers: z.object({
    /** Weekdays on which full model papers are written (empty = none). */
    days: z.array(z.enum(WEEKDAYS)).max(7),
    /** Papers on each of those days. */
    perDay: z.number().int().min(0).max(3),
  }),
  content: z.object({
    autoPublish: z.boolean(),
    telugu: z.boolean(),
    /** Share of drafted questions that must pass the independent check for a set to be kept. */
    minVerifiedRatio: z.number().min(0.1).max(1),
    /**
     * Most questions drafted, checked or explained in one model call (0 = no limit). Lower it
     * when a free tier refuses large requests (Groq's free tier: about 5).
     */
    questionsPerCall: z.number().int().min(0).max(40),
    newsFeeds: z.array(z.url()).max(30),
    newsMaxAgeDays: z.number().int().min(1).max(60),
    /** Extra instructions for the writer (style, focus areas, things to avoid). */
    guidance: z.string().max(3000),
  }),
  models: z.object({
    /** Providers that write, in order of preference. */
    writers: z.array(Provider).max(5),
    /** Providers that independently check, in order of preference. */
    checkers: z.array(Provider).max(5),
    anthropicModel: z.string().min(1),
    anthropicCheckerModel: z.string(),
    anthropicEffort: z.enum(['low', 'medium', 'high', 'xhigh', 'max']),
    geminiModel: z.string().min(1),
    groqModel: z.string().min(1),
    openaiModel: z.string().min(1),
    openaiBaseUrl: z.url(),
  }),
});
export type GenerationSettings = z.infer<typeof GenerationSettingsSchema>;

/** First-boot values, from environment variables. */
export function defaultSettings(config: Config): GenerationSettings {
  const [hh = '05', mm = '10'] = config.GENERATION_TIME.split(':');
  return {
    enabled: config.ENABLE_INTERNAL_SCHEDULER,
    dailyTime: `${hh.padStart(2, '0')}:${mm.padStart(2, '0')}`,
    timezone: config.GENERATION_TIMEZONE,
    daily: {
      cards: config.CARDS_PER_DAY,
      notes: config.MATERIALS_PER_DAY,
      practiceSets: config.SETS_PER_DAY,
      questionsPerSet: config.QUESTIONS_PER_SET,
    },
    papers: {
      days: config.WEEKLY_MOCK_DAY === 'OFF' ? [] : [config.WEEKLY_MOCK_DAY],
      perDay: 1,
    },
    content: {
      autoPublish: config.CONTENT_AUTO_PUBLISH,
      telugu: config.GENERATE_TELUGU,
      minVerifiedRatio: config.MIN_VERIFIED_RATIO,
      questionsPerCall: config.QUESTIONS_PER_CALL,
      newsFeeds: config.NEWS_FEEDS,
      newsMaxAgeDays: config.NEWS_MAX_AGE_DAYS,
      guidance: DEFAULT_GUIDANCE,
    },
    models: {
      writers: config.writers,
      checkers: config.checkers,
      anthropicModel: config.ANTHROPIC_MODEL,
      anthropicCheckerModel: config.ANTHROPIC_VERIFIER_MODEL,
      anthropicEffort: config.ANTHROPIC_EFFORT,
      geminiModel: config.GEMINI_MODEL,
      groqModel: config.GROQ_MODEL,
      openaiModel: config.OPENAI_MODEL,
      openaiBaseUrl: config.OPENAI_BASE_URL,
    },
  };
}

/**
 * Starting editorial guidance for the writer and checkers. It is only a default: edit it on the
 * admin page (Settings → Writer guidance) as the law, the exam or your priorities change.
 */
export const DEFAULT_GUIDANCE = `This is for TG LAWCET (Telangana). Include Telangana where a topic invites it: the Telangana movement and the formation of the state on 2 June 2014, its geography, rivers and districts, festivals such as Bathukamma and Bonalu, and state schemes; in current affairs, about one question in five on Telangana when the news allows.
Criminal law: from 1 July 2024 the Indian Penal Code, the Code of Criminal Procedure and the Indian Evidence Act were replaced by the Bharatiya Nyaya Sanhita, 2023 (BNS), the Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS) and the Bharatiya Sakshya Adhiniyam, 2023 (BSA). When an answer depends on a section number, use the new law and give the old equivalent in lawVersionNote (for example "BNS s. 103 (murder) corresponds to IPC s. 302").
Prefer principles, definitions, landmark cases and Articles of the Constitution over section-number trivia. Part C assumes elementary knowledge of basic legal principles and the Constitution of India, at the level of students who have finished Intermediate (Class 12).`;

const KEY = 'generation';

/** Saved settings merged over the defaults (so new fields get a value after an upgrade). */
export async function getSettings(db: Db, config: Config): Promise<GenerationSettings> {
  const defaults = defaultSettings(config);
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, KEY)).limit(1);
  if (!row) return defaults;
  const saved = row.value as Partial<Record<keyof GenerationSettings, Record<string, unknown>>> & {
    enabled?: boolean;
    dailyTime?: string;
    timezone?: string;
  };
  const merged = {
    ...defaults,
    ...saved,
    daily: { ...defaults.daily, ...saved.daily },
    papers: { ...defaults.papers, ...saved.papers },
    content: { ...defaults.content, ...saved.content },
    models: { ...defaults.models, ...saved.models },
  };
  const parsed = GenerationSettingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : defaults;
}

export async function saveSettings(db: Db, settings: GenerationSettings): Promise<GenerationSettings> {
  const value = GenerationSettingsSchema.parse(settings);
  await db
    .insert(appSettings)
    .values({ key: KEY, value })
    .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: new Date() } });
  return value;
}

/** Only providers whose API key is set can run. */
export function availableProviders(config: Config): ProviderId[] {
  const out: ProviderId[] = [];
  if (config.ANTHROPIC_API_KEY) out.push('anthropic');
  if (config.GEMINI_API_KEY) out.push('gemini');
  if (config.GROQ_API_KEY) out.push('groq');
  if (config.OPENAI_API_KEY) out.push('openai');
  if (config.LLM_PROVIDER === 'mock' || config.writers.includes('mock')) out.push('mock');
  return out;
}

/** `HH:MM` → a daily cron expression. */
export const dailyCron = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return `${m} ${h} * * *`;
};
