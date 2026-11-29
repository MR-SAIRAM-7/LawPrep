import pino, { type Logger } from 'pino';

import type { Config } from './config';

export function createLogger(config: Pick<Config, 'LOG_LEVEL'>): Logger {
  return pino({
    level: config.LOG_LEVEL,
    // Never log credentials.
    redact: [
      'req.headers.authorization',
      'headers.authorization',
      '*.ADMIN_TOKEN',
      '*.ANTHROPIC_API_KEY',
      '*.GEMINI_API_KEY',
      '*.GROQ_API_KEY',
      '*.OPENAI_API_KEY',
      '*.EXPO_ACCESS_TOKEN',
      '*.DATABASE_URL',
    ],
    base: { service: 'lawprep-api' },
  });
}

/** Adapts pino to the small logger interface the generator uses. */
export const plainLogger = (logger: Logger) => ({
  info: (m: string) => logger.info(m),
  warn: (m: string) => logger.warn(m),
  error: (m: string) => logger.error(m),
});
