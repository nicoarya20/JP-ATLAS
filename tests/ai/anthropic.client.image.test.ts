/** Messages client: image blocks in the user message and per-call timeout/max_tokens overrides. */
import { describe, expect, it } from 'bun:test';
import { envAiConfig } from '../../server/ai/ai.config';
import { AiUnavailableError, type ContentBlock, callTool } from '../../server/ai/anthropic.client';
import { installProviderStub, jsonResponse, TOOL_NAME, toolUse } from '../support/ai';

const CFG = envAiConfig({ SIMPLE_PM_AI: 'test-key-not-real', SIMPLE_PM_AI_TIMEOUT_MS: '30' }); // test-only
if (!CFG) throw new Error('test config must have a key');
const TOOL = { name: TOOL_NAME, description: 'd', input_schema: { type: 'object' } };
const BLOCKS: ContentBlock[] = [
  { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'aGVsbG8=' } }, // test-only
  { type: 'text', text: 'Salin tulisan di foto ini.' },
];

const provider = installProviderStub();

/** A provider that answers only after `ms`, unless the request is aborted first. */
const answerAfter = (ms: number) =>
  provider.on(
    ({ init }) =>
      new Promise((resolve, reject) => {
        const t = setTimeout(() => resolve(jsonResponse(toolUse({ ok: 1 }))), ms);
        init.signal?.addEventListener('abort', () => {
          clearTimeout(t);
          reject(init.signal?.reason);
        });
      }),
  );

describe('callTool with content blocks', () => {
  it('sends the image and text blocks as the user content', async () => {
    provider.answer({ text: 'x' });
    await callTool(CFG, { system: 'S', user: BLOCKS, tool: TOOL });
    expect(provider.calls[0]?.body.messages).toEqual([{ role: 'user', content: BLOCKS }]);
  });

  it('works the same through OpenRouter (same Messages body, bearer key)', async () => {
    const or = envAiConfig({ SIMPLE_PM_AI: 'sk-or-v1-not-real' }); // test-only
    if (!or) throw new Error('config');
    provider.answer({ text: 'x' });
    await callTool(or, { system: 'S', user: BLOCKS, tool: TOOL });
    const call = provider.calls[0];
    expect(call?.url).toBe('https://openrouter.ai/api/v1/messages');
    expect(call?.body.messages[0].content[0]).toMatchObject({ type: 'image' });
  });

  it('keeps a string user message a plain string with the configured max_tokens', async () => {
    provider.answer({ text: 'x' });
    await callTool(CFG, { system: 'S', user: 'cerita', tool: TOOL });
    const body = provider.calls[0]?.body;
    expect(body.messages).toEqual([{ role: 'user', content: 'cerita' }]);
    expect(body.max_tokens).toBe(CFG.maxTokens);
  });
});

describe('callTool per-call options', () => {
  it('sends the per-call max_tokens instead of the configured one', async () => {
    provider.answer({ text: 'x' });
    await callTool(CFG, { system: 'S', user: 'c', tool: TOOL }, undefined, { maxTokens: 3000 });
    expect(provider.calls[0]?.body.max_tokens).toBe(3000);
  });

  it('caps max_tokens at the 8000 ceiling and ignores a non-positive override', async () => {
    provider.answer({ text: 'x' });
    await callTool(CFG, { system: 'S', user: 'c', tool: TOOL }, undefined, { maxTokens: 99_999 });
    await callTool(CFG, { system: 'S', user: 'c', tool: TOOL }, undefined, { maxTokens: 0 });
    expect(provider.calls.map((c) => c.body.max_tokens)).toEqual([8000, CFG.maxTokens]);
  });

  it('waits past the configured timeout when the call raises it', async () => {
    answerAfter(80);
    const out = await callTool(CFG, { system: 'S', user: 'c', tool: TOOL }, undefined, {
      timeoutMs: 2000,
    });
    expect(out).toEqual({ ok: 1 });
  });

  it('still times out at the configured value without an override', async () => {
    answerAfter(500);
    const err = await callTool(CFG, { system: 'S', user: 'c', tool: TOOL }).catch((e) => e);
    expect(err).toBeInstanceOf(AiUnavailableError);
    expect((err as AiUnavailableError).reason).toBe('timeout');
  });
});
