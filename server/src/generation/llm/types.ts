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
  model?: string;
  effort?: Effort;
  maxTokens?: number;
  /** Structured task data, so the offline mock provider can produce matching content. */
  mockInput?: unknown;
}

export interface LlmResponse {
  json: unknown;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface LlmProvider {
  readonly name: 'anthropic' | 'mock';
  complete(req: LlmRequest): Promise<LlmResponse>;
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
