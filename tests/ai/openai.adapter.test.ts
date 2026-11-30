/** OpenAI-compatible adapter: request mapping, answer parsing and failure classification. */
import { describe, expect, it } from 'bun:test';
import { callTool } from '../../server/ai/ai.client';
import { type AiFailure, AiUnavailableError, type CallConfig } from '../../server/ai/ai.types';
import { installProviderStub, jsonResponse, TOOL_NAME } from '../support/ai';

const cfg = (over: Partial<CallConfig> = {}): CallConfig => ({
  provider: 'anthropic',
  keyRecognized: false,
  auth: 'bearer',
  apiKey: 'test-key-not-real', // test-only
  baseUrl: 'https://llm.example.test/v1',
  model: 'm1',
  timeoutMs: 300,
  maxTokens: 1000,
  adapter: 'openai_chat',
  ...over,
});
const CALL = {
  system: 'SYS',
  user: 'secret story text',
  tool: { name: TOOL_NAME, description: 'd', input_schema: { type: 'object' } },
};
const answer = (args: string, name = TOOL_NAME, finish = 'tool_calls') => ({
  choices: [
    {
      finish_reason: finish,
      message: { tool_calls: [{ function: { name, arguments: args } }] },
    },
  ],
  usage: { prompt_tokens: 11, completion_tokens: 7 },
});

const provider = installProviderStub();
const reply = (body: unknown, status = 200) => provider.on(() => jsonResponse(body, status));
const first = () => provider.calls[0] ?? { url: '', init: {}, body: null };

async function reasonOf(p: Promise<unknown>): Promise<AiUnavailableError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AiUnavailableError);
    return e as AiUnavailableError;
  }
  throw new Error('expected AiUnavailableError');
}

describe('openai adapter request', () => {
  it('maps system, forced tool and parses arguments', async () => {
    reply(answer('{"drafts":[1]}'));
    const out = await callTool(cfg(), CALL);
    expect(out).toEqual({ drafts: [1] });
    const { url, body, init } = first();
    expect(url).toBe('https://llm.example.test/v1/chat/completions');
    expect(init.redirect).toBe('manual');
    expect(body.messages[0]).toEqual({ role: 'system', content: 'SYS' });
    expect(body.messages[1]).toEqual({ role: 'user', content: 'secret story text' });
    expect(body.tools[0]).toEqual({
      type: 'function',
      function: { name: TOOL_NAME, description: 'd', parameters: { type: 'object' } },
    });
    expect(body.tool_choice.function.name).toBe(TOOL_NAME);
  });

  it('turns image blocks into image_url data URIs', async () => {
    reply(answer('{}'));
    await callTool(cfg(), {
      ...CALL,
      user: [
        { type: 'text', text: 'read this' },
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'QUJD' } },
      ],
    });
    expect(first().body.messages[1].content).toEqual([
      { type: 'text', text: 'read this' },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,QUJD' } },
    ]);
  });

  it('uses max_completion_tokens only for api.openai.com', async () => {
    reply(answer('{}'));
    await callTool(cfg({ baseUrl: 'https://api.openai.com/v1' }), CALL);
    expect(first().body.max_completion_tokens).toBe(1000);
    expect(first().body.max_tokens).toBeUndefined();
    await callTool(cfg(), CALL);
    expect(provider.calls[1]?.body.max_tokens).toBe(1000);
    expect(provider.calls[1]?.body.max_completion_tokens).toBeUndefined();
  });

  it('sends Authorization only when the key is non-empty', async () => {
    reply(answer('{}'));
    await callTool(cfg(), CALL);
    await callTool(cfg({ apiKey: '' }), CALL);
    const h0 = first().init.headers as Record<string, string>;
    const h1 = (provider.calls[1]?.init.headers ?? {}) as Record<string, string>;
    expect(h0.authorization).toBe('Bearer test-key-not-real');
    expect(h1.authorization).toBeUndefined();
  });
});

describe('openai adapter answer', () => {
  it('maps usage and calls onUsage', async () => {
    reply(answer('{}'));
    const seen: unknown[] = [];
    await callTool(cfg(), CALL, (u) => seen.push(u));
    expect(seen).toEqual([{ inputTokens: 11, outputTokens: 7 }]);
  });

  it('rejects invalid JSON arguments and a wrong function name', async () => {
    reply(answer('{not json'));
    expect((await reasonOf(callTool(cfg(), CALL))).reason).toBe('bad_response');
    reply(answer('{}', 'other_tool'));
    expect((await reasonOf(callTool(cfg(), CALL))).reason).toBe('bad_response');
  });

  it('reports finish_reason length as truncated', async () => {
    reply(answer('{"a":', TOOL_NAME, 'length'));
    expect((await reasonOf(callTool(cfg(), CALL))).reason).toBe('truncated');
  });
});

describe('openai adapter failures', () => {
  it.each([
    [401, 'auth'],
    [403, 'auth'],
    [404, 'not_found'],
    [429, 'rate_limited'],
    [500, 'http_server'],
    [302, 'http_client'],
  ] as const)('maps HTTP %i to %s without echoing the body', async (code, reason: AiFailure) => {
    reply({ error: { message: 'secret story text echoed' } }, code);
    const e = await reasonOf(callTool(cfg(), CALL));
    expect(e.reason).toBe(reason);
    expect(e.httpStatus).toBe(code);
    expect(e.message).not.toContain('secret');
  });

  it('maps a 400 mentioning tool_choice to unsupported, other 400 to http_client', async () => {
    reply({ error: { message: 'tool_choice is not supported' } }, 400);
    expect((await reasonOf(callTool(cfg(), CALL))).reason).toBe('unsupported');
    reply({ error: { message: 'bad model' } }, 400);
    expect((await reasonOf(callTool(cfg(), CALL))).reason).toBe('http_client');
  });

  it('maps a timeout to timeout', async () => {
    provider.on(() => {
      throw new DOMException('slow', 'TimeoutError');
    });
    expect((await reasonOf(callTool(cfg(), CALL))).reason).toBe('timeout');
  });
});
