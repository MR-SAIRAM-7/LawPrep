/**
 * Claude via the official Anthropic SDK.
 *
 * - Structured outputs (`output_config.format`) guarantee the reply parses as our JSON schema.
 * - Streaming with `finalMessage()` avoids HTTP timeouts on long generations.
 * - Server-side `fallbacks: "default"` re-runs a request another model if the first declines
 *   it (switch off with ANTHROPIC_FALLBACKS=false).
 * - Adaptive thinking is on by default for the current models; `effort` controls depth.
 */
import Anthropic from '@anthropic-ai/sdk';

import type { Config } from '../../config';

import { LlmError, type LlmProvider, type LlmRequest, type LlmResponse } from './types';

const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

export function anthropicProvider(
  config: Pick<Config, 'ANTHROPIC_API_KEY' | 'ANTHROPIC_MODEL' | 'ANTHROPIC_EFFORT' | 'ANTHROPIC_FALLBACKS'>,
  /** Test hook: a custom transport and retry count. */
  opts: { fetch?: typeof fetch; maxRetries?: number } = {},
): LlmProvider {
  const client = new Anthropic({
    apiKey: config.ANTHROPIC_API_KEY,
    maxRetries: opts.maxRetries ?? 3,
    timeout: 20 * 60 * 1000,
    ...(opts.fetch ? { fetch: opts.fetch } : {}),
  });

  return {
    name: 'anthropic',
    async complete(req: LlmRequest): Promise<LlmResponse> {
      let message: Anthropic.Beta.BetaMessage;
      try {
        const stream = client.beta.messages.stream({
          model: req.model ?? config.ANTHROPIC_MODEL,
          max_tokens: req.maxTokens ?? 64000,
          system: req.system,
          messages: [{ role: 'user', content: req.prompt }],
          output_config: {
            effort: req.effort ?? config.ANTHROPIC_EFFORT,
            format: { type: 'json_schema', schema: req.schema },
          },
          ...(config.ANTHROPIC_FALLBACKS ? { betas: [FALLBACK_BETA], fallbacks: 'default' as const } : {}),
        });
        message = await stream.finalMessage();
      } catch (e) {
        if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
          throw new LlmError(`Anthropic rejected the API key (${e.status}). Check ANTHROPIC_API_KEY.`, true);
        }
        if (e instanceof Anthropic.NotFoundError) {
          throw new LlmError(
            `Model not found: ${req.model ?? config.ANTHROPIC_MODEL}. Check ANTHROPIC_MODEL.`,
            true,
          );
        }
        if (e instanceof Anthropic.BadRequestError) {
          // Includes "credit balance too low", which no retry will fix.
          throw new LlmError(
            `Anthropic rejected the request: ${e.message}`,
            /credit|billing/i.test(e.message),
          );
        }
        if (e instanceof Anthropic.RateLimitError) {
          throw new LlmError('Anthropic rate limit reached after retries; try again later.');
        }
        if (e instanceof Anthropic.APIError)
          throw new LlmError(`Anthropic API error ${e.status}: ${e.message}`);
        throw new LlmError(`Could not reach Anthropic: ${e instanceof Error ? e.message : String(e)}`);
      }

      if (message.stop_reason === 'refusal') {
        throw new LlmError(
          `The model declined the ${req.purpose} request (${message.stop_details?.category ?? 'no category'})`,
        );
      }
      if (message.stop_reason === 'max_tokens') {
        throw new LlmError(`The ${req.purpose} response hit max_tokens before finishing`);
      }

      // After a mid-stream fallback, content holds the declined partial, a `fallback` block,
      // then the complete answer. Only text after the last boundary belongs to the answer.
      const lastFallback = message.content.map((b) => b.type).lastIndexOf('fallback');
      const text = message.content
        .slice(lastFallback + 1)
        .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('');

      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        throw new LlmError(`The ${req.purpose} response was not valid JSON`);
      }
      return {
        json,
        model: message.model,
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens,
      };
    },
  };
}
