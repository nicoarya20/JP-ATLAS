/** Per-slot auth header choice and the exact endpoint URL each adapter calls. */
import { describe, expect, it } from 'bun:test';
import { callTool } from '../../server/ai/ai.client';
import { chatUrl, endpointUrl, messagesUrl } from '../../server/ai/ai.endpoint';
import { authHeaderFor } from '../../server/ai/ai.key-policy';
import type { CallConfig } from '../../server/ai/ai.types';
import { installProviderStub, jsonResponse, TOOL_NAME, toolUse } from '../support/ai';

const CALL = {
  system: 'SYS',
  user: 'hi',
  tool: { name: TOOL_NAME, description: 'd', input_schema: { type: 'object' } },
};
const cfg = (over: Partial<CallConfig>): CallConfig => ({
  provider: 'anthropic',
  keyRecognized: true,
  auth: 'bearer',
  apiKey: 'fake-test-value', // test-only
  baseUrl: 'https://gw.example.test',
  model: 'm',
  timeoutMs: 300,
  maxTokens: 100,
  ...over,
});
const openAiAnswer = {
  choices: [
    {
      finish_reason: 'tool_calls',
      message: { tool_calls: [{ function: { name: TOOL_NAME, arguments: '{}' } }] },
    },
  ],
};

describe('authHeaderFor', () => {
  it('is automatic by adapter, with OpenRouter on bearer', () => {
    expect(authHeaderFor({ adapter: 'anthropic_messages', preset: 'custom' })).toBe('x-api-key');
    expect(
      authHeaderFor({ adapter: 'anthropic_messages', preset: 'anthropic', authHeader: null }),
    ).toBe('x-api-key');
    expect(authHeaderFor({ adapter: 'anthropic_messages', preset: 'openrouter' })).toBe('bearer');
    expect(authHeaderFor({ adapter: 'openai_chat', preset: 'custom' })).toBe('bearer');
  });

  it('honours an explicit choice over the adapter', () => {
    expect(
      authHeaderFor({ adapter: 'anthropic_messages', preset: 'custom', authHeader: 'bearer' }),
    ).toBe('bearer');
    expect(
      authHeaderFor({ adapter: 'openai_chat', preset: 'custom', authHeader: 'x-api-key' }),
    ).toBe('x-api-key');
  });
});

describe('endpoint urls', () => {
  it('does not double /v1 for the Messages endpoint', () => {
    expect(messagesUrl('https://gw.example.test/v1')).toBe('https://gw.example.test/v1/messages');
    expect(messagesUrl('https://gw.example.test/v1/')).toBe('https://gw.example.test/v1/messages');
    expect(messagesUrl('https://api.anthropic.com')).toBe('https://api.anthropic.com/v1/messages');
    expect(chatUrl('https://gw.example.test/v1')).toBe(
      'https://gw.example.test/v1/chat/completions',
    );
    expect(endpointUrl('openai_chat', 'https://x.test/v1')).toBe(
      'https://x.test/v1/chat/completions',
    );
  });
});

describe('adapters follow cfg.auth and the endpoint rule', () => {
  const provider = installProviderStub();

  it('openai adapter sends x-api-key and no Authorization when chosen', async () => {
    provider.on(() => jsonResponse(openAiAnswer));
    await callTool(
      cfg({ adapter: 'openai_chat', auth: 'x-api-key', baseUrl: 'https://gw.example.test/v1' }),
      CALL,
    );
    const headers = (provider.calls[0]?.init.headers ?? {}) as Record<string, string>;
    expect(headers['x-api-key']).toBe('fake-test-value');
    expect(Object.keys(headers).map((k) => k.toLowerCase())).not.toContain('authorization');
  });

  it('anthropic adapter with a /v1 base calls /v1/messages once', async () => {
    provider.on(() => jsonResponse(toolUse({})));
    await callTool(
      cfg({
        adapter: 'anthropic_messages',
        auth: 'x-api-key',
        baseUrl: 'https://gw.example.test/v1',
      }),
      CALL,
    );
    expect(provider.calls[0]?.url).toBe('https://gw.example.test/v1/messages');
  });

  it('anthropic adapter without /v1 is unchanged', async () => {
    provider.on(() => jsonResponse(toolUse({})));
    await callTool(cfg({ adapter: 'anthropic_messages', auth: 'x-api-key' }), CALL);
    expect(provider.calls[0]?.url).toBe('https://gw.example.test/v1/messages');
  });
});
