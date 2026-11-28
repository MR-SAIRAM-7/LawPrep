/**
 * Builds the writer and checker for a run from the admin-page settings (which providers, in
 * which order, which models) and the API keys present in the environment. A provider listed
 * in settings but without a key is left out; if none of the listed ones can run, every
 * provider with a key is used in a sensible order.
 */
import type { Config, ProviderId } from '../../config';
import { availableProviders, type GenerationSettings } from '../../settings';

import { anthropicProvider } from './anthropic';
import { chainProviders } from './chain';
import { geminiProvider } from './gemini';
import { mockProvider } from './mock';
import { openAiCompatibleProvider } from './openaiCompatible';
import type { LlmProvider } from './types';

const WRITER_ORDER: ProviderId[] = ['anthropic', 'gemini', 'openai', 'groq', 'mock'];
const CHECKER_ORDER: ProviderId[] = ['gemini', 'anthropic', 'openai', 'groq', 'mock'];

export const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

export interface Models {
  writer: LlmProvider | null;
  checker: LlmProvider | null;
  /** Providers listed in settings that can't run (no API key). */
  missingKeys: ProviderId[];
}

export function buildModels(
  config: Config,
  settings: Pick<GenerationSettings, 'models'>,
  opts: { fetch?: typeof fetch } = {},
): Models {
  const m = settings.models;
  const available = availableProviders(config);

  const make = (id: ProviderId, role: 'writer' | 'checker'): LlmProvider => {
    switch (id) {
      case 'anthropic':
        return anthropicProvider(
          {
            apiKey: config.ANTHROPIC_API_KEY,
            model: role === 'checker' && m.anthropicCheckerModel ? m.anthropicCheckerModel : m.anthropicModel,
            effort: m.anthropicEffort,
            fallbacks: config.ANTHROPIC_FALLBACKS,
          },
          { fetch: opts.fetch },
        );
      case 'gemini':
        return geminiProvider({ apiKey: config.GEMINI_API_KEY, model: m.geminiModel }, { fetch: opts.fetch });
      case 'groq':
        return openAiCompatibleProvider(
          {
            id: 'groq',
            name: 'Groq',
            apiKey: config.GROQ_API_KEY,
            model: m.groqModel,
            baseUrl: GROQ_BASE_URL,
            jsonMode: config.GROQ_JSON_MODE,
          },
          { fetch: opts.fetch },
        );
      case 'openai':
        return openAiCompatibleProvider(
          {
            id: 'openai',
            name: 'OpenAI-compatible API',
            apiKey: config.OPENAI_API_KEY,
            model: m.openaiModel,
            baseUrl: m.openaiBaseUrl,
            jsonMode: config.OPENAI_JSON_MODE,
          },
          { fetch: opts.fetch },
        );
      case 'mock':
        return mockProvider();
    }
  };

  const resolve = (listed: readonly ProviderId[], fallbackOrder: ProviderId[]): ProviderId[] => {
    const usable = listed.filter((p) => available.includes(p));
    if (usable.length) return usable;
    return fallbackOrder.filter((p) => available.includes(p));
  };

  const writerIds = resolve(m.writers, WRITER_ORDER);
  let checkerIds = resolve(m.checkers, CHECKER_ORDER);
  // When the checkers were not chosen explicitly, lead with a provider other than the writer.
  if (!m.checkers.length && checkerIds.length > 1 && checkerIds[0] === writerIds[0]) {
    checkerIds = [...checkerIds.slice(1), checkerIds[0]];
  }

  const writer = chainProviders(writerIds.map((id) => make(id, 'writer')));
  const checker = chainProviders(checkerIds.map((id) => make(id, 'checker'))) ?? writer;
  const missingKeys = [...new Set([...m.writers, ...m.checkers])].filter((p) => !available.includes(p));
  return { writer, checker, missingKeys };
}
