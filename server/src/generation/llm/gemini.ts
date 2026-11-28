/**
 * Google Gemini through the Gemini API (REST, generativelanguage.googleapis.com).
 * JSON output is requested with `responseMimeType` + `responseJsonSchema`; if a model rejects
 * the schema, the request is repeated in plain JSON mode with the schema in the prompt.
 * The reply is validated against the Zod schema afterwards either way.
 */
import {
  fetchWithRetry,
  httpError,
  LlmError,
  parseJsonText,
  schemaInstruction,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
} from './types';

export interface GeminiOptions {
  apiKey: string;
  model: string;
  baseUrl?: string;
}

interface GeminiResponse {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
  modelVersion?: string;
}

const BLOCKED = new Set([
  'SAFETY',
  'RECITATION',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
  'LANGUAGE',
  'OTHER',
]);

export function geminiProvider(
  options: GeminiOptions,
  opts: { fetch?: typeof fetch; retries?: number } = {},
): LlmProvider {
  const fetchImpl = opts.fetch ?? fetch;
  const base = (options.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
  const label = `gemini:${options.model}`;

  async function call(req: LlmRequest, withSchema: boolean): Promise<Response> {
    return fetchWithRetry(
      fetchImpl,
      `${base}/models/${encodeURIComponent(options.model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': options.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.system }] },
          contents: [
            {
              role: 'user',
              parts: [{ text: withSchema ? req.prompt : req.prompt + schemaInstruction(req.schema) }],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            ...(withSchema ? { responseJsonSchema: req.schema } : {}),
            maxOutputTokens: req.maxTokens ?? 32768,
          },
        }),
      },
      { label: 'Gemini', retries: opts.retries },
    );
  }

  return {
    id: 'gemini',
    label,
    async complete(req: LlmRequest): Promise<LlmResponse> {
      let res = await call(req, true);
      if (res.status === 400) {
        // Some models accept only part of JSON Schema: fall back to JSON mode.
        res = await call(req, false);
      }
      if (!res.ok) throw await httpError(res, 'Gemini');
      const body = (await res.json()) as GeminiResponse;
      if (body.promptFeedback?.blockReason) {
        throw new LlmError(`Gemini declined the ${req.purpose} request (${body.promptFeedback.blockReason})`);
      }
      const candidate = body.candidates?.[0];
      const reason = candidate?.finishReason ?? 'UNKNOWN';
      if (reason === 'MAX_TOKENS')
        throw new LlmError(`The ${req.purpose} response hit Gemini's output limit`);
      if (BLOCKED.has(reason)) throw new LlmError(`Gemini declined the ${req.purpose} request (${reason})`);
      const text = (candidate?.content?.parts ?? [])
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('');
      if (!text) throw new LlmError(`Gemini returned no text for ${req.purpose} (${reason})`);
      const usage = body.usageMetadata ?? {};
      return {
        json: parseJsonText(text, req.purpose),
        model: `gemini:${body.modelVersion ?? options.model}`,
        inputTokens: usage.promptTokenCount ?? 0,
        outputTokens: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
      };
    },
  };
}
