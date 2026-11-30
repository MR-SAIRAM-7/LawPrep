/**
 * Gemini, Groq / OpenAI-compatible providers and the fallback chain, against fake transports.
 * Checks the exact requests (URL, auth header, JSON-schema output) and failure handling.
 */
import { describe, expect, it } from 'vitest';

import { loadConfig } from '../src/config';
import { chainProviders } from '../src/generation/llm/chain';
import { geminiProvider } from '../src/generation/llm/gemini';
import { openAiCompatibleProvider } from '../src/generation/llm/openaiCompatible';
import { buildModels } from '../src/generation/llm/registry';
import { LlmError, type LlmProvider } from '../src/generation/llm/types';
import { defaultSettings } from '../src/settings';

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

function transport(responses: (() => Response)[]) {
  const calls: { url: string; headers: Headers; body: Record<string, any> }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  let i = 0;
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      headers: new Headers(init?.headers),
      body: JSON.parse(String(init?.body)),
    });
    return responses[Math.min(i++, responses.length - 1)]();
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const json =
  (body: unknown, status = 200) =>
  () =>
    Response.json(body, { status });

describe('Gemini', () => {
  const ok = {
    candidates: [
      {
        content: { parts: [{ text: 'thinking…', thought: true }, { text: '{"a":1}' }] },
        finishReason: 'STOP',
      },
    ],
    usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 20, thoughtsTokenCount: 5 },
    modelVersion: 'gemini-2.5-flash',
  };

  it('asks for JSON matching the schema and reads the answer (not the thoughts)', async () => {
    const t = transport([json(ok)]);
    const res = await geminiProvider(
      { apiKey: 'g-key', model: 'gemini-2.5-flash' },
      { fetch: t.fetchImpl, retries: 0 },
    ).complete(request);
    expect(res).toEqual({
      json: { a: 1 },
      model: 'gemini:gemini-2.5-flash',
      inputTokens: 50,
      outputTokens: 25,
    });
    expect(t.calls[0].url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    );
    expect(t.calls[0].headers.get('x-goog-api-key')).toBe('g-key');
    expect(t.calls[0].body.systemInstruction.parts[0].text).toBe('system prompt');
    expect(t.calls[0].body.generationConfig).toMatchObject({
      responseMimeType: 'application/json',
      responseJsonSchema: request.schema,
    });
  });

  it('falls back to JSON mode with the schema in the prompt when the schema is rejected', async () => {
    const t = transport([json({ error: { message: 'schema not supported' } }, 400), json(ok)]);
    await geminiProvider({ apiKey: 'g', model: 'm' }, { fetch: t.fetchImpl, retries: 0 }).complete(request);
    expect(t.calls[1].body.generationConfig.responseJsonSchema).toBeUndefined();
    expect(t.calls[1].body.contents[0].parts[0].text).toContain('<schema>');
  });

  it('reports blocked, truncated and unauthorised requests', async () => {
    const run = (r: () => Response) =>
      geminiProvider({ apiKey: 'g', model: 'm' }, { fetch: transport([r]).fetchImpl, retries: 0 }).complete(
        request,
      );
    await expect(run(json({ candidates: [{ finishReason: 'SAFETY' }] }))).rejects.toThrow(/declined/);
    await expect(
      run(json({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{' }] } }] })),
    ).rejects.toThrow(/output limit/);
    const err = await run(json({ error: {} }, 403)).catch((e: unknown) => e);
    expect((err as LlmError).fatal).toBe(true);
  });
});

describe('Groq / OpenAI-compatible', () => {
  const ok = {
    model: 'openai/gpt-oss-120b',
    choices: [{ message: { content: '{"a":2}' }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 40, completion_tokens: 10 },
  };
  const groq = (fetchImpl: typeof fetch, jsonMode: 'schema' | 'object' = 'schema') =>
    openAiCompatibleProvider(
      {
        id: 'groq',
        name: 'Groq',
        apiKey: 'gsk',
        model: 'openai/gpt-oss-120b',
        baseUrl: 'https://api.groq.com/openai/v1',
        jsonMode,
      },
      { fetch: fetchImpl, retries: 0 },
    );

  it('sends a strict json_schema chat completion', async () => {
    const t = transport([json(ok)]);
    const res = await groq(t.fetchImpl).complete(request);
    expect(res).toEqual({
      json: { a: 2 },
      model: 'groq:openai/gpt-oss-120b',
      inputTokens: 40,
      outputTokens: 10,
    });
    expect(t.calls[0].url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(t.calls[0].headers.get('authorization')).toBe('Bearer gsk');
    expect(t.calls[0].body).toMatchObject({
      model: 'openai/gpt-oss-120b',
      messages: [
        { role: 'system', content: 'system prompt' },
        { role: 'user', content: 'write questions' },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'questions', strict: true, schema: request.schema },
      },
    });
  });

  it('retries in JSON mode when the model does not support schemas, and strips code fences', async () => {
    const fenced = {
      ...ok,
      choices: [{ message: { content: '```json\n{"a":3}\n```' }, finish_reason: 'stop' }],
    };
    const t = transport([json({ error: 'json_schema not supported' }, 400), json(fenced)]);
    const res = await groq(t.fetchImpl).complete(request);
    expect(res.json).toEqual({ a: 3 });
    expect(t.calls[1].body.response_format).toEqual({ type: 'json_object' });
    expect(t.calls[1].body.messages[1].content).toContain('<schema>');
  });

  // Groq's free tier: 8,000 tokens per minute, counting the requested max_completion_tokens.
  const tooLarge = (requested: number) =>
    json(
      {
        error: {
          message: `Request too large for model \`openai/gpt-oss-120b\` in organization \`org_x\` service tier \`on_demand\` on tokens per minute (TPM): Limit 8000, Requested ${requested}, please reduce your message size and try again.`,
          type: 'tokens',
          code: 'rate_limit_exceeded',
        },
      },
      413,
    );

  it('fits a request inside a per-request token limit, then sizes later requests from the start', async () => {
    const t = transport([tooLarge(32768 + 400), json(ok), json(ok)]);
    const provider = groq(t.fetchImpl);
    const res = await provider.complete(request);
    expect(res.json).toEqual({ a: 2 });
    expect(t.calls.map((c) => c.body.max_completion_tokens)).toEqual([32768, 8000 - 400 - 32]);

    await provider.complete(request);
    expect(t.calls).toHaveLength(3);
    const third = t.calls[2].body.max_completion_tokens;
    expect(third).toBeGreaterThanOrEqual(1024);
    expect(third).toBeLessThan(8000);
  });

  it('stops without retrying when the prompt alone nearly fills the limit', async () => {
    const t = transport([tooLarge(32768 + 7500)]);
    await expect(groq(t.fetchImpl).complete(request)).rejects.toThrow(/too large.*Questions per model call/s);
    expect(t.calls).toHaveLength(1);
  });

  it('explains a truncated reply when the output budget was cut to fit the limit', async () => {
    const truncated = { choices: [{ message: { content: '{' }, finish_reason: 'length' }] };
    const t = transport([tooLarge(32768 + 400), json(truncated)]);
    await expect(groq(t.fetchImpl).complete(request)).rejects.toThrow(
      /output budget.*Questions per model call/s,
    );
  });

  it('reports truncation and refusals', async () => {
    const run = (body: unknown) => groq(transport([json(body)]).fetchImpl).complete(request);
    await expect(run({ choices: [{ message: { content: '{' }, finish_reason: 'length' }] })).rejects.toThrow(
      /output limit/,
    );
    await expect(
      run({ choices: [{ message: { content: null, refusal: 'no' }, finish_reason: 'stop' }] }),
    ).rejects.toThrow(/declined/);
  });
});

describe('quotas and retries', () => {
  const gemini = (fetchImpl: typeof fetch, retries = 2) =>
    geminiProvider({ apiKey: 'g', model: 'gemini-2.5-flash' }, { fetch: fetchImpl, retries });
  const groq = (fetchImpl: typeof fetch, retries = 2) =>
    openAiCompatibleProvider(
      {
        id: 'groq',
        name: 'Groq',
        apiKey: 'q',
        model: 'm',
        baseUrl: 'https://api.groq.com/openai/v1',
        jsonMode: 'schema',
      },
      { fetch: fetchImpl, retries },
    );
  const geminiQuota = (quotaId: string, retryDelay = '0.01s') =>
    json(
      {
        error: {
          code: 429,
          message: 'You exceeded your current quota, please check your plan and billing details.',
          status: 'RESOURCE_EXHAUSTED',
          details: [
            { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId }] },
            { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay },
          ],
        },
      },
      429,
    );
  const geminiOk = json({
    candidates: [{ content: { parts: [{ text: '{"a":1}' }] }, finishReason: 'STOP' }],
    usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 },
  });

  it('skips a provider for the rest of the run once its daily quota is used up, without retrying', async () => {
    const t = transport([geminiQuota('GenerateRequestsPerDayPerProjectPerModel-FreeTier')]);
    const err = await gemini(t.fetchImpl)
      .complete(request)
      .catch((e: unknown) => e);
    expect((err as LlmError).fatal).toBe(true);
    expect((err as LlmError).message).toMatch(/daily quota/);
    expect(t.calls).toHaveLength(1);

    const g = transport([
      json(
        {
          error: {
            message:
              'Rate limit reached for model `m` on tokens per day (TPD): Limit 200000, Used 199000, Requested 5000.',
          },
        },
        429,
      ),
    ]);
    expect(
      (
        (await groq(g.fetchImpl)
          .complete(request)
          .catch((e: unknown) => e)) as LlmError
      ).fatal,
    ).toBe(true);
    expect(g.calls).toHaveLength(1);
  });

  it("waits for Gemini's per-minute limit using the delay in the reply", async () => {
    const t = transport([geminiQuota('GenerateRequestsPerMinutePerProjectPerModel-FreeTier'), geminiOk]);
    const res = await gemini(t.fetchImpl).complete(request);
    expect(res.json).toEqual({ a: 1 });
    expect(t.calls).toHaveLength(2);
  });

  it('does not wait out a long Retry-After; the next provider takes over instead', async () => {
    const t = transport([
      () =>
        new Response('{"error":{"message":"slow down"}}', {
          status: 429,
          headers: { 'retry-after': '3600' },
        }),
    ]);
    const err = await groq(t.fetchImpl)
      .complete(request)
      .catch((e: unknown) => e);
    expect((err as LlmError).fatal).toBe(false);
    expect(t.calls).toHaveLength(1);
  });
});

describe('fallback chain', () => {
  const failing = (id: string, fatal = false): LlmProvider => ({
    id,
    label: `${id}:x`,
    complete: async () => {
      throw new LlmError(`${id} down`, fatal);
    },
  });
  const working: LlmProvider = {
    id: 'ok',
    label: 'ok:y',
    complete: async () => ({ json: { a: 1 }, model: 'ok:y', inputTokens: 1, outputTokens: 1 }),
  };

  it('uses the next provider and records why', async () => {
    const res = await chainProviders([failing('gemini'), working])!.complete(request);
    expect(res.model).toBe('ok:y');
    expect(res.notes?.[0]).toMatch(/gemini:x failed: gemini down/);
  });

  it('skips a provider whose key was rejected for the rest of the run', async () => {
    let calls = 0;
    const counting: LlmProvider = {
      ...failing('groq', true),
      complete: async () => {
        calls += 1;
        throw new LlmError('bad key', true);
      },
    };
    const chain = chainProviders([counting, working])!;
    await chain.complete(request);
    await chain.complete(request);
    expect(calls).toBe(1);
  });

  it('fails only when every provider fails, fatal only if all were fatal', async () => {
    const err = await chainProviders([failing('a'), failing('b', true)])!
      .complete(request)
      .catch((e: unknown) => e);
    expect((err as LlmError).message).toMatch(/Every model failed/);
    expect((err as LlmError).fatal).toBe(false);
  });
});

describe('model selection from settings', () => {
  const config = loadConfig({
    DATABASE_URL: 'postgres://x/y',
    ANTHROPIC_API_KEY: 'a',
    GEMINI_API_KEY: 'g',
    GROQ_API_KEY: 'q',
  });

  it('writes with the first listed provider and checks with a different one by default', () => {
    const m = buildModels(config, defaultSettings(config));
    expect(m.writer?.label).toBe(
      'anthropic:claude-opus-5-5 → gemini:gemini-2.5-flash → groq:openai/gpt-oss-120b',
    );
    expect(m.checker?.label.startsWith('gemini:')).toBe(true);
  });

  it('follows the order and models chosen on the admin page, ignoring providers without keys', () => {
    const settings = defaultSettings(config);
    settings.models = {
      ...settings.models,
      writers: ['groq', 'openai', 'gemini'],
      checkers: ['anthropic'],
      groqModel: 'llama-3.3-70b-versatile',
    };
    const m = buildModels(config, settings);
    expect(m.writer?.label).toBe('groq:llama-3.3-70b-versatile → gemini:gemini-2.5-flash');
    expect(m.checker?.label).toBe('anthropic:claude-opus-5-5');
    expect(m.missingKeys).toEqual(['openai']);
  });
});
