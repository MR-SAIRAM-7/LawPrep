/**
 * The Claude provider against a fake transport: checks the exact request the SDK sends
 * (model, structured output schema, effort, server-side fallback) and how responses,
 * fallbacks, refusals and errors are handled. No network or API key needed.
 */
import { describe, expect, it } from 'vitest';

import { anthropicProvider } from '../src/generation/llm/anthropic';
import { LlmError } from '../src/generation/llm/types';

const config = {
  ANTHROPIC_API_KEY: 'sk-ant-test',
  ANTHROPIC_MODEL: 'claude-opus-5-5',
  ANTHROPIC_EFFORT: 'high' as const,
  ANTHROPIC_FALLBACKS: true,
};

type Block = { type: string; text?: string; [k: string]: unknown };

function sse(blocks: Block[], stopReason = 'end_turn', extra: Record<string, unknown> = {}): string {
  const events: [string, unknown][] = [
    [
      'message_start',
      {
        type: 'message_start',
        message: {
          id: 'msg_1',
          type: 'message',
          role: 'assistant',
          model: 'claude-opus-5-5',
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: 1200, output_tokens: 1 },
        },
      },
    ],
  ];
  blocks.forEach((b, index) => {
    const start = b.type === 'text' ? { type: 'text', text: '' } : b;
    events.push(['content_block_start', { type: 'content_block_start', index, content_block: start }]);
    if (b.type === 'text') {
      events.push([
        'content_block_delta',
        { type: 'content_block_delta', index, delta: { type: 'text_delta', text: b.text } },
      ]);
    }
    events.push(['content_block_stop', { type: 'content_block_stop', index }]);
  });
  events.push([
    'message_delta',
    {
      type: 'message_delta',
      delta: { stop_reason: stopReason, stop_sequence: null, ...extra },
      usage: { output_tokens: 345 },
    },
  ]);
  events.push(['message_stop', { type: 'message_stop' }]);
  return events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join('');
}

function fakeTransport(respond: () => Response) {
  const calls: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(input),
      headers: new Headers(init?.headers),
      body: JSON.parse(String(init?.body)),
    });
    return respond();
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const stream = (body: string) =>
  new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });

const request = {
  purpose: 'questions',
  system: 'system prompt',
  prompt: 'write questions',
  schema: {
    type: 'object',
    properties: { a: { type: 'number' } },
    required: ['a'],
    additionalProperties: false,
  },
};

describe('Anthropic provider', () => {
  it('sends a streaming structured-output request with effort and server-side fallback', async () => {
    const t = fakeTransport(() => stream(sse([{ type: 'text', text: '{"a":1}' }])));
    const res = await anthropicProvider(config, { fetch: t.fetchImpl, maxRetries: 0 }).complete(request);
    expect(res).toEqual({ json: { a: 1 }, model: 'claude-opus-5-5', inputTokens: 1200, outputTokens: 345 });

    const call = t.calls[0];
    expect(call.url).toContain('/v1/messages');
    expect(call.headers.get('authorization')).toBe('Bearer sk-ant-test');
    expect(call.headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    expect(call.body).toMatchObject({
      model: 'claude-opus-5-5',
      stream: true,
      max_tokens: 64000,
      system: 'system prompt',
      messages: [{ role: 'user', content: 'write questions' }],
      output_config: { effort: 'high', format: { type: 'json_schema', schema: request.schema } },
      fallbacks: 'default',
    });
    expect(call.body).not.toHaveProperty('thinking');
    expect(call.body).not.toHaveProperty('temperature');
  });

  it('omits the fallback beta when disabled', async () => {
    const t = fakeTransport(() => stream(sse([{ type: 'text', text: '{"a":2}' }])));
    await anthropicProvider(
      { ...config, ANTHROPIC_FALLBACKS: false },
      { fetch: t.fetchImpl, maxRetries: 0 },
    ).complete(request);
    expect(t.calls[0].headers.get('anthropic-beta') ?? '').not.toContain('server-side-fallback');
    expect(t.calls[0].body).not.toHaveProperty('fallbacks');
  });

  it('reads only the answer after a mid-stream fallback boundary', async () => {
    const blocks = [
      { type: 'text', text: '{"a":' },
      { type: 'fallback', from: { model: 'claude-opus-5-5' }, to: { model: 'claude-opus-4-8' } },
      { type: 'text', text: '{"a":3}' },
    ];
    const t = fakeTransport(() => stream(sse(blocks)));
    const res = await anthropicProvider(config, { fetch: t.fetchImpl, maxRetries: 0 }).complete(request);
    expect(res.json).toEqual({ a: 3 });
  });

  it('turns refusals, truncation and bad JSON into task errors', async () => {
    const run = (body: string) =>
      anthropicProvider(config, {
        fetch: fakeTransport(() => stream(body)).fetchImpl,
        maxRetries: 0,
      }).complete(request);
    await expect(
      run(sse([], 'refusal', { stop_details: { type: 'refusal', category: null } })),
    ).rejects.toThrow(/declined/);
    await expect(run(sse([{ type: 'text', text: '{"a":' }], 'max_tokens'))).rejects.toThrow(/max_tokens/);
    await expect(run(sse([{ type: 'text', text: 'not json' }]))).rejects.toThrow(/not valid JSON/);
  });

  it('marks a rejected API key as fatal so the run stops', async () => {
    const t = fakeTransport(
      () =>
        new Response(
          JSON.stringify({
            type: 'error',
            error: { type: 'authentication_error', message: 'invalid x-api-key' },
          }),
          {
            status: 401,
            headers: { 'content-type': 'application/json' },
          },
        ),
    );
    const err = await anthropicProvider(config, { fetch: t.fetchImpl, maxRetries: 0 })
      .complete(request)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LlmError);
    expect((err as LlmError).fatal).toBe(true);
  });
});
