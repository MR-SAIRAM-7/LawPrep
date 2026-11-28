/**
 * Any OpenAI-compatible Chat Completions API: Groq, OpenAI, and others such as OpenRouter,
 * DeepSeek or Together (set the base URL). JSON output uses `response_format` json_schema
 * (strict) when the model supports it; on a 400 the request is repeated in JSON mode with
 * the schema in the prompt. The reply is validated against the Zod schema afterwards.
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

export interface OpenAiCompatibleOptions {
  /** `groq`, `openai`, … */
  id: string;
  /** Shown in errors, e.g. "Groq". */
  name: string;
  apiKey: string;
  model: string;
  baseUrl: string;
  jsonMode: 'schema' | 'object';
}

interface ChatResponse {
  model?: string;
  choices?: { message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

export function openAiCompatibleProvider(
  options: OpenAiCompatibleOptions,
  opts: { fetch?: typeof fetch; retries?: number } = {},
): LlmProvider {
  const fetchImpl = opts.fetch ?? fetch;
  const url = `${options.baseUrl.replace(/\/+$/, '')}/chat/completions`;

  async function call(req: LlmRequest, mode: 'schema' | 'object'): Promise<Response> {
    const prompt = mode === 'schema' ? req.prompt : req.prompt + schemaInstruction(req.schema);
    return fetchWithRetry(
      fetchImpl,
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${options.apiKey}` },
        body: JSON.stringify({
          model: options.model,
          messages: [
            { role: 'system', content: req.system },
            { role: 'user', content: prompt },
          ],
          response_format:
            mode === 'schema'
              ? {
                  type: 'json_schema',
                  json_schema: {
                    name: req.purpose.replace(/[^a-zA-Z0-9_-]/g, '_'),
                    strict: true,
                    schema: req.schema,
                  },
                }
              : { type: 'json_object' },
          max_completion_tokens: req.maxTokens ?? 32768,
        }),
      },
      { label: options.name, retries: opts.retries },
    );
  }

  return {
    id: options.id,
    label: `${options.id}:${options.model}`,
    async complete(req: LlmRequest): Promise<LlmResponse> {
      let res = await call(req, options.jsonMode);
      if (res.status === 400 && options.jsonMode === 'schema') res = await call(req, 'object');
      if (!res.ok) throw await httpError(res, options.name);
      const body = (await res.json()) as ChatResponse;
      const choice = body.choices?.[0];
      if (choice?.message?.refusal) throw new LlmError(`${options.name} declined the ${req.purpose} request`);
      if (choice?.finish_reason === 'length')
        throw new LlmError(`The ${req.purpose} response hit ${options.name}'s output limit`);
      if (choice?.finish_reason === 'content_filter')
        throw new LlmError(`${options.name} filtered the ${req.purpose} response`);
      const text = choice?.message?.content ?? '';
      if (!text) throw new LlmError(`${options.name} returned no content for ${req.purpose}`);
      return {
        json: parseJsonText(text, req.purpose),
        model: `${options.id}:${body.model ?? options.model}`,
        inputTokens: body.usage?.prompt_tokens ?? 0,
        outputTokens: body.usage?.completion_tokens ?? 0,
      };
    },
  };
}
