/** Compatibility mode on the wire: flag off is today's request byte for byte, flag on has no system and a folded first user message. */
import { describe, expect, it } from 'bun:test';
import { callTool } from '../../server/ai/ai.client';
import { streamChat } from '../../server/ai/ai.stream';
import type { ResolvedAi } from '../../server/ai/ai.types';
import { installProviderStub, jsonResponse, TOOL_NAME, toolUse } from '../support/ai';

const base = {
  source: 'db',
  slotId: 's1',
  provider: 'anthropic',
  keyRecognized: true,
  auth: 'bearer',
  apiKey: 'test-key-not-real', // test-only
  baseUrl: 'https://proxy.example.test/v1', // test-only
  model: 'm',
  timeoutMs: 2000,
  maxTokens: 100,
} as const;
const cfg = (adapter: ResolvedAi['adapter'], systemInUser?: boolean): ResolvedAi => ({
  ...base,
  adapter,
  ...(systemInUser === undefined ? {} : { systemInUser }),
});
const SYS = 'Follow rule A.';
const CALL = {
  system: SYS,
  user: 'question',
  tool: { name: TOOL_NAME, description: 'd', input_schema: {} },
};
const REQ = { system: SYS, messages: [{ role: 'user' as const, content: 'question' }] };

const provider = installProviderStub();
const openAiTool = () =>
  jsonResponse({
    choices: [{ message: { tool_calls: [{ function: { name: TOOL_NAME, arguments: '{}' } }] } }],
  });
const sse = (events: string[]) => new Response(events.map((e) => `data: ${e}\n\n`).join(''));
const anthropicSse = () =>
  sse([
    JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'x' } }),
    JSON.stringify({ type: 'message_stop' }),
  ]);
const openAiSse = () =>
  sse([
    JSON.stringify({ choices: [{ delta: { content: 'x' }, finish_reason: 'stop' }] }),
    '[DONE]',
  ]);
async function drain(c: ResolvedAi) {
  for await (const _ of streamChat(c, REQ, {})) void _;
}
const rawBody = () => provider.calls[0]?.init.body as string;

describe('flag off: requests stay byte-identical', () => {
  it('anthropic tool call', async () => {
    provider.on(() => jsonResponse(toolUse({})));
    await callTool(cfg('anthropic_messages'), CALL);
    const off = rawBody();
    await callTool(cfg('anthropic_messages', false), CALL);
    expect(provider.calls[1]?.init.body).toBe(off);
    expect(off).toBe(
      `{"model":"m","max_tokens":100,"system":"${SYS}","messages":[{"role":"user","content":"question"}],"tools":[{"name":"${TOOL_NAME}","description":"d","input_schema":{}}],"tool_choice":{"type":"tool","name":"${TOOL_NAME}"}}`,
    );
  });

  it('openai tool call', async () => {
    provider.on(openAiTool);
    await callTool(cfg('openai_chat'), CALL);
    await callTool(cfg('openai_chat', false), CALL);
    expect(provider.calls[1]?.init.body).toBe(rawBody());
    expect(provider.calls[0]?.body.messages).toEqual([
      { role: 'system', content: SYS },
      { role: 'user', content: 'question' },
    ]);
  });

  it('anthropic stream', async () => {
    provider.on(anthropicSse);
    await drain(cfg('anthropic_messages'));
    await drain(cfg('anthropic_messages', false));
    expect(provider.calls[1]?.init.body).toBe(rawBody());
    expect(provider.calls[0]?.body.system).toBe(SYS);
    expect(provider.calls[0]?.body.messages).toEqual(REQ.messages);
  });

  it('openai stream', async () => {
    provider.on(openAiSse);
    await drain(cfg('openai_chat'));
    await drain(cfg('openai_chat', false));
    expect(provider.calls[1]?.init.body).toBe(rawBody());
    expect(provider.calls[0]?.body.messages).toEqual([
      { role: 'system', content: SYS },
      ...REQ.messages,
    ]);
  });
});

describe('flag on: no system, the first user message carries it', () => {
  const folded = (text: string) => {
    expect(text).toContain(`<instructions>\n${SYS}\n</instructions>`);
    expect(text).toContain('<user_message>\nquestion\n</user_message>');
  };

  it('anthropic tool call', async () => {
    provider.on(() => jsonResponse(toolUse({})));
    await callTool(cfg('anthropic_messages', true), CALL);
    const body = provider.calls[0]?.body;
    expect('system' in body).toBe(false);
    folded(body.messages[0].content);
  });

  it('openai tool call', async () => {
    provider.on(openAiTool);
    await callTool(cfg('openai_chat', true), CALL);
    const messages = provider.calls[0]?.body.messages;
    expect(messages).toHaveLength(1);
    expect(messages[0].role).toBe('user');
    folded(messages[0].content);
  });

  it('anthropic stream', async () => {
    provider.on(anthropicSse);
    await drain(cfg('anthropic_messages', true));
    const body = provider.calls[0]?.body;
    expect('system' in body).toBe(false);
    folded(body.messages[0].content);
  });

  it('openai stream', async () => {
    provider.on(openAiSse);
    await drain(cfg('openai_chat', true));
    const messages = provider.calls[0]?.body.messages;
    expect(messages.map((m: { role: string }) => m.role)).toEqual(['user']);
    folded(messages[0].content);
  });
});
