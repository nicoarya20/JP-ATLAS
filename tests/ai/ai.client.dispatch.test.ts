/** callTool picks the wire adapter from `cfg.adapter`; absent means Anthropic Messages. */
import { describe, expect, it } from 'bun:test';
import { callTool } from '../../server/ai/ai.client';
import type { CallConfig } from '../../server/ai/ai.types';
import { installProviderStub, jsonResponse, TOOL_NAME, toolUse } from '../support/ai';

const base: CallConfig = {
  provider: 'anthropic',
  keyRecognized: true,
  auth: 'x-api-key',
  apiKey: 'test-key-not-real', // test-only
  baseUrl: 'https://host.example.test/v1',
  model: 'm',
  timeoutMs: 300,
  maxTokens: 100,
};
const CALL = {
  system: 'S',
  user: 'u',
  tool: { name: TOOL_NAME, description: 'd', input_schema: {} },
};
const provider = installProviderStub();

describe('callTool dispatch', () => {
  it('uses the OpenAI adapter for openai_chat', async () => {
    provider.on(() =>
      jsonResponse({
        choices: [
          { message: { tool_calls: [{ function: { name: TOOL_NAME, arguments: '{"k":1}' } }] } },
        ],
      }),
    );
    expect(await callTool({ ...base, adapter: 'openai_chat' }, CALL)).toEqual({ k: 1 });
    expect(provider.calls[0]?.url).toBe('https://host.example.test/v1/chat/completions');
  });

  it('uses Anthropic for anthropic_messages and when adapter is missing', async () => {
    provider.on(() => jsonResponse(toolUse({ k: 2 })));
    expect(await callTool({ ...base, adapter: 'anthropic_messages' }, CALL)).toEqual({ k: 2 });
    expect(await callTool(base, CALL)).toEqual({ k: 2 });
    expect(provider.calls.map((c) => c.url)).toEqual([
      'https://host.example.test/v1/v1/messages',
      'https://host.example.test/v1/v1/messages',
    ]);
  });
});
