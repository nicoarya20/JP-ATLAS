/** Connection test canary: a provider that drops `system` fails with system_ignored unless compatibility mode is on. */
import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import {
  INSTRUCTIONS_IGNORED_TEXT,
  runProviderTest,
  SYSTEM_IGNORED_TEXT,
} from '../../server/ai/ai.provider-test';
import type { CallConfig } from '../../server/ai/ai.types';
import * as usageRecord from '../../server/ai/ai.usage.record';
import { installProviderStub, jsonResponse, pingNonceOf } from '../support/ai';

const cfg = (over: Partial<CallConfig> = {}): CallConfig => ({
  adapter: 'openai_chat',
  provider: 'anthropic',
  keyRecognized: true,
  auth: 'bearer',
  apiKey: 'test-key-not-real', // test-only
  baseUrl: 'https://proxy.example.test/v1', // test-only
  model: 'm',
  timeoutMs: 2000,
  maxTokens: 100,
  ...over,
});

const provider = installProviderStub();
let ledger: ReturnType<typeof spyOn<typeof usageRecord, 'recordUsage'>> | null = null;
beforeEach(() => {
  // The ledger write is fire-and-forget; keep these unit tests off the database.
  ledger = spyOn(usageRecord, 'recordUsage').mockImplementation(() => undefined);
});
afterEach(() => ledger?.mockRestore());

const openAiPing = (input: unknown) =>
  jsonResponse({
    choices: [
      {
        message: { tool_calls: [{ function: { name: 'ping', arguments: JSON.stringify(input) } }] },
      },
    ],
  });
const anthropicPing = (input: unknown) =>
  jsonResponse({ stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'ping', input }] });

/** A provider that reads the prompt it was sent and echoes the canary only where it can see it. */
function fakeProvider(honoursSystem: boolean, wire: 'openai' | 'anthropic') {
  provider.on((call) => {
    const sent = JSON.stringify(call.body);
    const sawIt = pingNonceOf(sent) !== '' && (honoursSystem || !hasSystem(call.body));
    const input = { ok: true, word: sawIt ? pingNonceOf(sent) : 'hello' };
    return wire === 'openai' ? openAiPing(input) : anthropicPing(input);
  });
}
// biome-ignore lint/suspicious/noExplicitAny: provider bodies of both wires are inspected loosely
const hasSystem = (b: any) =>
  Boolean(b.system) || b.messages?.some((m: { role: string }) => m.role === 'system');

describe.each(['openai', 'anthropic'] as const)('%s wire', (wire) => {
  const adapter = wire === 'openai' ? 'openai_chat' : 'anthropic_messages';

  it('a provider that drops system gets system_ignored with the flag off', async () => {
    // Drops the system field, but would see the nonce if it were in a user message.
    provider.on((call) => {
      const userOnly = JSON.stringify(
        call.body.messages.filter((m: { role: string }) => m.role === 'user'),
      );
      const input = { ok: true, word: pingNonceOf(userOnly) || 'hello' };
      return wire === 'openai' ? openAiPing(input) : anthropicPing(input);
    });
    const res = await runProviderTest(cfg({ adapter }), 'task_draft');
    expect(res.ok).toBe(false);
    expect(res.code).toBe('system_ignored');
    expect(res.reason).toBe(SYSTEM_IGNORED_TEXT);
    expect(provider.calls).toHaveLength(1);
  });

  it('the same provider passes with the flag on, through the folded path', async () => {
    provider.on((call) => {
      const userOnly = JSON.stringify(
        call.body.messages.filter((m: { role: string }) => m.role === 'user'),
      );
      const input = { ok: true, word: pingNonceOf(userOnly) || 'hello' };
      return wire === 'openai' ? openAiPing(input) : anthropicPing(input);
    });
    const res = await runProviderTest(cfg({ adapter, systemInUser: true }), 'task_draft');
    expect(res.ok).toBe(true);
    expect(hasSystem(provider.calls[0]?.body)).toBe(false);
    expect(provider.calls).toHaveLength(1);
  });

  it('a provider that honours system passes with the flag off', async () => {
    fakeProvider(true, wire);
    const res = await runProviderTest(cfg({ adapter }), 'task_draft');
    expect(res.ok).toBe(true);
    expect(res.code).toBeUndefined();
  });
});

describe('flag on but the model still ignores the canary', () => {
  it('says so instead of blaming the system prompt', async () => {
    provider.on(() => openAiPing({ ok: true, word: 'hello' }));
    const res = await runProviderTest(cfg({ systemInUser: true }), 'task_draft');
    expect(res.ok).toBe(false);
    expect(res.code).toBe('instructions_ignored');
    expect(res.reason).toBe(INSTRUCTIONS_IGNORED_TEXT);
  });

  it('a different nonce on every test', async () => {
    provider.on(() => openAiPing({ ok: true, word: 'x' }));
    await runProviderTest(cfg(), 'task_draft');
    await runProviderTest(cfg(), 'task_draft');
    const [a, b] = provider.calls.map((c) => pingNonceOf(JSON.stringify(c.body)));
    expect(a).toMatch(/^PING-[0-9a-f]{8}$/);
    expect(a).not.toBe(b);
  });

  it('matches the canary regardless of case', async () => {
    provider.on((call) =>
      openAiPing({ ok: true, word: pingNonceOf(JSON.stringify(call.body)).toLowerCase() }),
    );
    expect((await runProviderTest(cfg(), 'task_draft')).ok).toBe(true);
  });

  it('writes a failed canary to the ledger as an error, a passed one as ok', async () => {
    provider.on(() => openAiPing({ ok: true, word: 'hello' }));
    await runProviderTest(cfg(), 'task_draft');
    expect(ledger?.mock.calls.at(-1)?.[0]).toMatchObject({
      source: 'test',
      status: 'error',
      failureKind: 'bad_response',
    });
    provider.on((call) => openAiPing({ ok: true, word: pingNonceOf(JSON.stringify(call.body)) }));
    await runProviderTest(cfg(), 'task_draft');
    expect(ledger?.mock.calls.at(-1)?.[0]).toMatchObject({ status: 'ok', failureKind: null });
  });

  it('leaves room for the canary in the token ceiling of the ping', async () => {
    provider.on(() => openAiPing({ ok: true, word: 'x' }));
    await runProviderTest(cfg(), 'task_draft');
    const sent = JSON.stringify(provider.calls[0]?.body);
    const nonce = pingNonceOf(sent);
    const ceiling =
      provider.calls[0]?.body.max_tokens ?? provider.calls[0]?.body.max_completion_tokens;
    // Worst case: one token per character of the whole tool input.
    expect(JSON.stringify({ ok: true, word: nonce }).length).toBeLessThanOrEqual(ceiling);
  });
});
