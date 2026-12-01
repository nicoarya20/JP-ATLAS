import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import {
  BREAKER_BASE_COOLDOWN_MS,
  breakerAllow,
  breakerReport,
  breakerView,
  resetBreakers,
  setBreakerClock,
} from '../../server/ai/ai.breaker';
import * as chainMod from '../../server/ai/ai.chain';
import * as clientMod from '../../server/ai/ai.client';
import { AI_TEST_FAILURE_TEXT } from '../../server/ai/ai.provider-test';
import { runStream, runTool } from '../../server/ai/ai.run';
import * as streamMod from '../../server/ai/ai.stream';
import { AiUnavailableError, type ResolvedAi } from '../../server/ai/ai.types';
import * as recordMod from '../../server/ai/ai.usage.record';

const SLOT = 'slot-d2-probe';
const ctx = { feature: 'task_draft', userId: null, source: 'feature' } as const;
const req = { system: 'x', messages: [{ role: 'user' as const, content: 'x' }] };
const call = { system: 'x', user: 'x', tool: { name: 't', description: 'd', input_schema: {} } };
const cfg: ResolvedAi = {
  adapter: 'openai_chat',
  source: 'env',
  slotId: SLOT,
  provider: 'anthropic',
  keyRecognized: true,
  auth: 'x-api-key',
  apiKey: 'k', // test-only
  baseUrl: 'http://127.0.0.1:1',
  model: 'd2-breaker-model',
  timeoutMs: 1000,
  maxTokens: 100,
};

let now = 1_000_000;
let spies: { mockRestore(): void }[] = [];

/** Opens the breaker, then moves the clock past the cooldown so the next call is the probe. */
function reachHalfOpen(): void {
  for (let i = 0; i < 3; i++) breakerReport(SLOT, { ok: false, kind: 'network' });
  now += BREAKER_BASE_COOLDOWN_MS;
}

beforeEach(() => {
  now = 1_000_000;
  setBreakerClock(() => now);
  resetBreakers();
  spies.push(
    // The slot id has no ai_slot row (FK), and these tests only look at the breaker.
    spyOn(recordMod, 'recordUsage').mockImplementation(() => undefined),
    spyOn(chainMod, 'resolveChain').mockResolvedValue([{ cfg, slotRole: 'primary' }]),
  );
});
afterEach(() => {
  for (const s of spies) s.mockRestore();
  spies = [];
  setBreakerClock();
  resetBreakers();
});

/** After the cooldown the slot must admit a fresh probe, i.e. the old one was released. */
function expectProbeFreed(): void {
  now += BREAKER_BASE_COOLDOWN_MS * 2;
  expect(breakerAllow(SLOT)).toBe(true);
}

describe('breaker half-open probe release', () => {
  it('releases the probe when the probe stream is aborted', async () => {
    reachHalfOpen();
    const ac = new AbortController();
    spies.push(
      spyOn(streamMod, 'streamChat').mockImplementation(async function* () {
        yield { type: 'delta', text: 'x' } as const;
        ac.abort();
        yield { type: 'done', finish: 'stop' } as const;
      }),
    );
    for await (const _ of runStream(ctx, req, { signal: ac.signal })) {
      // drain
    }
    expect(breakerView(SLOT).state).toBe('half_open');
    expect(breakerAllow(SLOT)).toBe(true);
  });

  it('releases the probe when the generator is closed early', async () => {
    reachHalfOpen();
    spies.push(
      spyOn(streamMod, 'streamChat').mockImplementation(async function* () {
        yield { type: 'delta', text: 'x' } as const;
        yield { type: 'delta', text: 'y' } as const;
      }),
    );
    const g = runStream(ctx, req, { signal: new AbortController().signal });
    await g.next();
    await g.return(undefined);
    expectProbeFreed();
  });

  it('releases the probe when runStream rethrows a non-AI error', async () => {
    reachHalfOpen();
    spies.push(
      spyOn(streamMod, 'streamChat').mockImplementation(async function* () {
        yield* [];
        throw new TypeError('boom');
      }),
    );
    const g = runStream(ctx, req, { signal: new AbortController().signal });
    await expect(g.next()).rejects.toBeInstanceOf(TypeError);
    expectProbeFreed();
  });

  it('releases the probe when runTool rethrows a non-AI error', async () => {
    reachHalfOpen();
    spies.push(spyOn(clientMod, 'callTool').mockRejectedValue(new TypeError('boom')));
    await expect(runTool(ctx, call)).rejects.toBeInstanceOf(TypeError);
    expectProbeFreed();
  });

  it('still reopens the breaker when the probe fails with an AI error', async () => {
    reachHalfOpen();
    spies.push(spyOn(clientMod, 'callTool').mockRejectedValue(new AiUnavailableError('network')));
    await expect(runTool(ctx, call)).rejects.toBeInstanceOf(AiUnavailableError);
    expect(breakerView(SLOT).state).toBe('open');
  });
});

describe('all candidates breaker-skipped', () => {
  it('throws breaker_open with an Indonesian message instead of network', async () => {
    for (let i = 0; i < 3; i++) breakerReport(SLOT, { ok: false, kind: 'network' });
    await expect(runTool(ctx, call)).rejects.toMatchObject({ reason: 'breaker_open' });
    const g = runStream(ctx, req, { signal: new AbortController().signal });
    await expect(g.next()).rejects.toMatchObject({ reason: 'breaker_open' });
    expect(AI_TEST_FAILURE_TEXT.breaker_open).toBe(
      'Semua penyedia AI sedang dijeda sementara, coba lagi sebentar lagi.',
    );
  });
});
