/**
 * Any OpenAI-compatible Chat Completions API: Groq, OpenAI, and others such as OpenRouter,
 * DeepSeek or Together (set the base URL). JSON output uses `response_format` json_schema
 * (strict) when the model supports it; on a 400 the request is repeated in JSON mode with
 * the schema in the prompt. The reply is validated against the Zod schema afterwards.
 *
 * Token limits per request: Groq's free tier allows a few thousand tokens per minute per model
 * and counts the requested `max_completion_tokens` against it, so asking for the usual 32k
 * output is refused ("Request too large … Limit 8000, Requested 33128"). The provider then
 * learns the limit, repeats the request once with an output budget that fits, and sizes later
 * requests to fit from the start.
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
  /** Output tokens to ask for when the request doesn't say. */
  maxOutputTokens?: number;
}

interface ChatResponse {
  model?: string;
  choices?: { message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

const DEFAULT_MAX_OUTPUT_TOKENS = 32_768;
/** Below this the reply can't hold a useful batch: the prompt alone nearly fills the limit. */
const MIN_OUTPUT_TOKENS = 1_024;

/** "Request too large … Limit 8000, Requested 33128" (how Groq and OpenAI report it). */
export function parseTooLarge(body: string): { limit: number; requested: number } | null {
  if (!/request too large/i.test(body)) return null;
  const m = /Limit (\d+), Requested (\d+)/i.exec(body);
  return m ? { limit: Number(m[1]), requested: Number(m[2]) } : null;
}

type JsonMode = OpenAiCompatibleOptions['jsonMode'];

export function openAiCompatibleProvider(
  options: OpenAiCompatibleOptions,
  opts: { fetch?: typeof fetch; retries?: number } = {},
): LlmProvider {
  const fetchImpl = opts.fetch ?? fetch;
  const url = `${options.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const defaultBudget = options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
  // Learned from a "Request too large" reply: input plus output tokens allowed per request.
  let tokenLimit: number | null = null;
  // Prompt tokens per character sent, measured from replies (Telugu takes more than English).
  let tokensPerChar = 0.5;

  const userPrompt = (req: LlmRequest, mode: JsonMode) =>
    mode === 'schema' ? req.prompt : req.prompt + schemaInstruction(req.schema);
  const promptChars = (req: LlmRequest, mode: JsonMode) =>
    req.system.length +
    userPrompt(req, mode).length +
    (mode === 'schema' ? JSON.stringify(req.schema).length : 0);

  /** The output budget to ask for: what the request wants, within the learned limit. */
  const budgetFor = (req: LlmRequest, mode: JsonMode) => {
    const wanted = req.maxTokens ?? defaultBudget;
    if (tokenLimit === null) return wanted;
    const input = Math.ceil(promptChars(req, mode) * tokensPerChar * 1.1) + 200;
    return Math.min(wanted, tokenLimit - input);
  };

  const tooLarge = (req: LlmRequest, limit: number) =>
    new LlmError(
      `The ${req.purpose} request is too large for ${options.name}'s limit of ${limit} tokens per request. ` +
        'Lower "Questions per model call" on the admin page (Settings → Content).',
    );

  async function call(req: LlmRequest, mode: JsonMode, maxTokens: number): Promise<Response> {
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
            { role: 'user', content: userPrompt(req, mode) },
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
          max_completion_tokens: maxTokens,
        }),
      },
      { label: options.name, retries: opts.retries },
    );
  }

  /** Sends the request; if it is refused as too large, learns the limit and sends it once more to fit. */
  async function send(req: LlmRequest, mode: JsonMode): Promise<{ res: Response; budget: number }> {
    const budget = budgetFor(req, mode);
    if (tokenLimit !== null && budget < MIN_OUTPUT_TOKENS) throw tooLarge(req, tokenLimit);
    const res = await call(req, mode, budget);
    if (res.status !== 413 && res.status !== 429) return { res, budget };
    const refused = parseTooLarge(
      await res
        .clone()
        .text()
        .catch(() => ''),
    );
    if (!refused) return { res, budget };
    // "Requested" is the prompt's tokens plus the output budget we asked for.
    const input = refused.requested - budget;
    tokenLimit = refused.limit;
    if (input > 0) tokensPerChar = input / promptChars(req, mode);
    const fitted = Math.min(budget, refused.limit - Math.max(input, 0) - 32);
    if (fitted < MIN_OUTPUT_TOKENS) throw tooLarge(req, refused.limit);
    return { res: await call(req, mode, fitted), budget: fitted };
  }

  return {
    id: options.id,
    label: `${options.id}:${options.model}`,
    async complete(req: LlmRequest): Promise<LlmResponse> {
      let mode: JsonMode = options.jsonMode;
      let { res, budget } = await send(req, mode);
      if (res.status === 400 && mode === 'schema') {
        mode = 'object';
        ({ res, budget } = await send(req, mode));
      }
      if (!res.ok) throw await httpError(res, options.name);
      const body = (await res.json()) as ChatResponse;
      const promptTokens = body.usage?.prompt_tokens ?? 0;
      if (promptTokens > 0) tokensPerChar = promptTokens / promptChars(req, mode);
      const choice = body.choices?.[0];
      if (choice?.message?.refusal) throw new LlmError(`${options.name} declined the ${req.purpose} request`);
      if (choice?.finish_reason === 'length') {
        throw new LlmError(
          budget < (req.maxTokens ?? defaultBudget)
            ? `The ${req.purpose} response used up the ${budget}-token output budget that fits ${options.name}'s ` +
                'limit. Lower "Questions per model call" on the admin page (Settings → Content).'
            : `The ${req.purpose} response hit ${options.name}'s output limit`,
        );
      }
      if (choice?.finish_reason === 'content_filter')
        throw new LlmError(`${options.name} filtered the ${req.purpose} response`);
      const text = choice?.message?.content ?? '';
      if (!text) throw new LlmError(`${options.name} returned no content for ${req.purpose}`);
      return {
        json: parseJsonText(text, req.purpose),
        model: `${options.id}:${body.model ?? options.model}`,
        inputTokens: promptTokens,
        outputTokens: body.usage?.completion_tokens ?? 0,
      };
    },
  };
}
