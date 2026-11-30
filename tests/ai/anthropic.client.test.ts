/** Anthropic client (A1): request shape, and every failure becomes AiUnavailableError without leaking content. */
import { describe, expect, it } from 'bun:test';
import { envAiConfig } from '../../server/ai/ai.config';
import { type AiFailure, AiUnavailableError, callTool } from '../../server/ai/anthropic.client';
import { installProviderStub, jsonResponse, TOOL_NAME, toolUse } from '../support/ai';

const CFG = envAiConfig({ SIMPLE_PM_AI: 'test-key-not-real', SIMPLE_PM_AI_TIMEOUT_MS: '500' }); // test-only
if (!CFG) throw new Error('test config must have a key');
const CALL = {
  system: 'SYS',
  user: 'secret story text',
  tool: { name: TOOL_NAME, description: 'd', input_schema: { type: 'object' } },
};

const provider = installProviderStub();
const reply = (body: unknown, status = 200) => provider.on(() => jsonResponse(body, status));

async function reasonOf(p: Promise<unknown>): Promise<AiUnavailableError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AiUnavailableError);
    return e as AiUnavailableError;
  }
  throw new Error('expected AiUnavailableError');
}

describe('callTool', () => {
  it('posts the story and forces the tool, returning the tool input', async () => {
    reply(toolUse({ drafts: [] }));
    const out = await callTool(CFG, CALL);
    expect(out).toEqual({ drafts: [] });
    const { url, init, body } = provider.calls[0] ?? { url: '', init: {}, body: null };
    expect(url).toBe(`${CFG.baseUrl}/v1/messages`);
    const headers = init.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe(CFG.apiKey);
    expect(headers['anthropic-version']).toBe('2023-06-01');
    expect(body).toMatchObject({
      model: CFG.model,
      max_tokens: CFG.maxTokens,
      system: 'SYS',
      tool_choice: { type: 'tool', name: TOOL_NAME },
    });
    expect(body.messages).toEqual([{ role: 'user', content: 'secret story text' }]);
  });

  it('sends an OpenRouter key as a bearer token to the OpenRouter Messages endpoint', async () => {
    const or = envAiConfig({ SIMPLE_PM_AI: 'sk-or-v1-not-real' }); // test-only
    if (!or) throw new Error('test config must have a key');
    reply(toolUse({ drafts: [] }));
    expect(await callTool(or, CALL)).toEqual({ drafts: [] });
    const { url, init, body } = provider.calls[0] ?? { url: '', init: {}, body: null };
    expect(url).toBe('https://openrouter.ai/api/v1/messages');
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer sk-or-v1-not-real');
    expect(headers['x-api-key']).toBeUndefined();
    expect(body).toMatchObject({ model: 'anthropic/claude-haiku-5.5' });
  });

  it('never sends a bearer header for an Anthropic key', async () => {
    reply(toolUse({ drafts: [] }));
    await callTool(CFG, CALL);
    const headers = (provider.calls[0]?.init.headers ?? {}) as Record<string, string>;
    expect(headers.authorization).toBeUndefined();
  });

  it.each([
    [429, 'rate_limited'],
    [500, 'http_server'],
    [529, 'http_server'],
    [401, 'auth'],
  ] as const)('maps HTTP %i to %s', async (code, reason: AiFailure) => {
    reply({ error: { message: 'secret story text echoed' } }, code);
    const e = await reasonOf(callTool(CFG, CALL));
    expect(e.reason).toBe(reason);
    expect(e.httpStatus).toBe(code);
    expect(e.message).not.toContain('secret story text');
  });

  it('maps a network error to network and never echoes its message', async () => {
    provider.on(() => {
      throw new Error('connect ECONNREFUSED secret story text');
    });
    const e = await reasonOf(callTool(CFG, CALL));
    expect(e.reason).toBe('network');
    expect(e.message).not.toContain('secret');
  });

  it('maps a timeout to timeout', async () => {
    provider.on(() => {
      throw new DOMException('timed out', 'TimeoutError');
    });
    expect((await reasonOf(callTool(CFG, CALL))).reason).toBe('timeout');
  });

  it('aborts a request that outlives the configured timeout', async () => {
    provider.on(
      ({ init }) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    const slow = envAiConfig({ SIMPLE_PM_AI: 'k', SIMPLE_PM_AI_TIMEOUT_MS: '30' }); // test-only
    if (!slow) throw new Error('config');
    expect((await reasonOf(callTool(slow, CALL))).reason).toBe('timeout');
  });

  it('refuses a non-JSON body, a missing tool call and a cut-off answer', async () => {
    provider.on(() => new Response('<html>gateway</html>', { status: 200 }));
    expect((await reasonOf(callTool(CFG, CALL))).reason).toBe('bad_response');
    reply({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'hi' }] });
    expect((await reasonOf(callTool(CFG, CALL))).reason).toBe('bad_response');
    reply({ ...toolUse({ drafts: [] }), stop_reason: 'max_tokens' });
    expect((await reasonOf(callTool(CFG, CALL))).reason).toBe('truncated');
    reply(null);
    expect((await reasonOf(callTool(CFG, CALL))).reason).toBe('bad_response');
  });
});
