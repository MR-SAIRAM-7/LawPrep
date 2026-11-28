/** The narrow interface the generator needs from a language model. */
import { z } from 'zod';

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface LlmRequest {
  /** What the call is for (`questions`, `verify`, `card`, `material`, `review`); used in logs and by the mock. */
  purpose: string;
  system: string;
  prompt: string;
  /** JSON Schema the response must follow (structured outputs). */
  schema: Record<string, unknown>;
  effort?: Effort;
  maxTokens?: number;
  /** Structured task data, so the offline mock provider can produce matching content. */
  mockInput?: unknown;
}

export interface LlmResponse {
  json: unknown;
  /** `provider:model` that produced the answer, e.g. `gemini:gemini-2.5-flash`. */
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** Providers that failed before this one answered (from a fallback chain). */
  notes?: string[];
}

export interface LlmProvider {
  /** Provider id: anthropic, gemini, groq, openai, mock, or a chain such as `gemini→groq`. */
  readonly id: string;
  /** `provider:model` for logs and the admin page. */
  readonly label: string;
  complete(req: LlmRequest): Promise<LlmResponse>;
}

/** The instruction added to the prompt when a provider can't enforce the schema itself. */
export function schemaInstruction(schema: Record<string, unknown>): string {
  return `\n\nRespond with only one JSON object, no other text, matching this JSON Schema:\n<schema>\n${JSON.stringify(schema)}\n</schema>`;
}

/** Parses model text as JSON, tolerating a Markdown code fence around it. */
export function parseJsonText(text: string, purpose: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    throw new LlmError(`The ${purpose} response was not valid JSON`);
  }
}

/** Retries transient HTTP failures (429, 5xx, network) with backoff; returns the last response. */
export async function fetchWithRetry(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  opts: { retries?: number; timeoutMs?: number; label: string },
): Promise<Response> {
  const retries = opts.retries ?? 3;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(url, {
        ...init,
        signal: AbortSignal.timeout(opts.timeoutMs ?? 10 * 60_000),
      });
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        const after = Number(res.headers.get('retry-after'));
        await sleep(
          Number.isFinite(after) && after > 0 ? Math.min(after * 1000, 30_000) : 1000 * 2 ** attempt,
        );
        continue;
      }
      return res;
    } catch (e) {
      lastError = e;
      if (attempt < retries) await sleep(1000 * 2 ** attempt);
    }
  }
  throw new LlmError(
    `Could not reach ${opts.label}: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Turns a non-OK HTTP response into an LlmError; bad keys and missing models are fatal. */
export async function httpError(res: Response, label: string): Promise<LlmError> {
  let detail = '';
  try {
    detail = (await res.text()).slice(0, 300);
  } catch {
    // ignore
  }
  if (res.status === 401 || res.status === 403) {
    return new LlmError(`${label} rejected the API key (${res.status}). Check its API key.`, true);
  }
  if (res.status === 404) return new LlmError(`${label}: model not found (404). Check the model name.`, true);
  if (res.status === 429) return new LlmError(`${label}: rate limit or quota reached (429) ${detail}`);
  return new LlmError(`${label} error ${res.status}: ${detail}`);
}

/** `fatal` errors (bad key, no credit) stop the whole run instead of each task failing in turn. */
export class LlmError extends Error {
  constructor(
    message: string,
    readonly fatal = false,
  ) {
    super(message);
  }
}

const UNSUPPORTED_KEYS = new Set([
  '$schema',
  'minLength',
  'maxLength',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minItems',
  'maxItems',
  'uniqueItems',
  'pattern',
  'format',
  'default',
  'examples',
]);

function clean(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(clean);
  if (!node || typeof node !== 'object') return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (UNSUPPORTED_KEYS.has(k)) continue;
    out[k] = clean(v);
  }
  if (out.type === 'object' && out.properties && typeof out.properties === 'object') {
    out.additionalProperties = false;
    out.required = Object.keys(out.properties as object);
  }
  return out;
}

/**
 * Converts a Zod schema into a JSON Schema that structured outputs accept: every object
 * closed and fully required, and constraints the API doesn't support removed. The parsed
 * response is still validated against the original Zod schema, which enforces them.
 */
export function toStructuredSchema(schema: z.ZodType): Record<string, unknown> {
  return clean(z.toJSONSchema(schema, { target: 'draft-2020-12', io: 'output' })) as Record<string, unknown>;
}
