import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { eq } from 'drizzle-orm';
import * as breakerMod from '../../server/ai/ai.breaker';
import * as chainMod from '../../server/ai/ai.chain';
import * as clientMod from '../../server/ai/ai.client';
import * as failoverMod from '../../server/ai/ai.failover';
import { runProviderTest } from '../../server/ai/ai.provider-test';
import * as quotaMod from '../../server/ai/ai.quota';
import { AiNotConfiguredError, runStream, runTool } from '../../server/ai/ai.run';
import * as streamMod from '../../server/ai/ai.stream';
import { AiUnavailableError, type ResolvedAi } from '../../server/ai/ai.types';
import { db } from '../../server/db';
import { aiUsageEvent } from '../../server/db/schema.ai-usage';
import { pingNonceOf } from '../support/ai';
import { purgeOrphanFailoverSince } from '../support/ai.ledger-cleanup';

const SECRET_PROMPT = 'RAHASIA-PROMPT-b1';
const SECRET_ANSWER = 'RAHASIA-JAWABAN-b1';
const call = {
  system: SECRET_PROMPT,
  user: SECRET_PROMPT,
  tool: { name: 't', description: 'd', input_schema: { type: 'object' } },
};
let model: string;
let startedAt: Date;
const models: string[] = [];

const cfgOf = (suffix: string): ResolvedAi => ({
  adapter: 'openai_chat',
  source: 'env',
  slotId: null,
  provider: 'anthropic',
  keyRecognized: true,
  auth: 'x-api-key',
  apiKey: 'k', // test-only
  baseUrl: 'http://127.0.0.1:1',
  model: `${model}-${suffix}`,
  timeoutMs: 1000,
  maxTokens: 100,
});
const cand = (suffix: string, slotRole: 'primary' | 'backup' = 'primary') => ({
  cfg: cfgOf(suffix),
  slotRole,
});
const ctx = { feature: 'task_draft', userId: null, source: 'feature' } as const;

async function rows() {
  for (let i = 0; i < 50; i++) {
    const found = (await db.select().from(aiUsageEvent)).filter((r) => r.model.startsWith(model));
    if (found.length > 0 && (i > 3 || found.length >= 2))
      return found.sort((a, b) => a.attempt - b.attempt);
    await Bun.sleep(20);
  }
  return [];
}

let spies: { mockRestore(): void }[] = [];
const useChain = (...c: ReturnType<typeof cand>[]) =>
  spies.push(spyOn(chainMod, 'resolveChain').mockResolvedValue(c));

beforeEach(() => {
  startedAt = new Date();
  model = `b1-model-${crypto.randomUUID().slice(0, 8)}`;
  models.push(model);
});
afterEach(async () => {
  for (const s of spies) s.mockRestore();
  spies = [];
  await purgeOrphanFailoverSince(startedAt);
  for (const m of models.splice(0)) {
    const all = await db.select().from(aiUsageEvent);
    for (const r of all.filter((x) => x.model.startsWith(m))) {
      await db.delete(aiUsageEvent).where(eq(aiUsageEvent.id, r.id));
    }
  }
});

describe('runTool', () => {
  it('records one ok row with tokens and never the content', async () => {
    useChain(cand('a'));
    spies.push(
      spyOn(clientMod, 'callTool').mockImplementation(async (_c, _call, onUsage) => {
        onUsage?.({ inputTokens: 10, outputTokens: 5 });
        return { answer: SECRET_ANSWER };
      }),
    );
    const r = await runTool(ctx, call);
    expect(r.value).toEqual({ answer: SECRET_ANSWER });
    expect(r.usage).toEqual({ inputTokens: 10, outputTokens: 5 });
    const [row, ...rest] = await rows();
    expect(rest).toHaveLength(0);
    expect(row).toMatchObject({
      status: 'ok',
      attempt: 1,
      source: 'feature',
      feature: 'task_draft',
      inputTokens: 10,
      outputTokens: 5,
      failureKind: null,
    });
    const text = JSON.stringify(row);
    expect(text).not.toContain(SECRET_PROMPT);
    expect(text).not.toContain(SECRET_ANSWER);
  });

  it('records an error row and rethrows when failover is not allowed', async () => {
    useChain(cand('a'), cand('b', 'backup'));
    const fn = spyOn(clientMod, 'callTool').mockRejectedValue(new AiUnavailableError('auth', 401));
    spies.push(fn, spyOn(failoverMod, 'failoverAllowed').mockReturnValue(false));
    await expect(runTool(ctx, call)).rejects.toBeInstanceOf(AiUnavailableError);
    expect(fn).toHaveBeenCalledTimes(1);
    const [row, ...rest] = await rows();
    expect(rest).toHaveLength(0);
    expect(row).toMatchObject({
      status: 'error',
      failureKind: 'auth',
      httpStatus: 401,
      inputTokens: null,
    });
  });

  it('numbers failover attempts 1, 2 and records the recovered event', async () => {
    useChain(cand('a'), cand('b', 'backup'));
    let n = 0;
    spies.push(
      spyOn(clientMod, 'callTool').mockImplementation(async () => {
        n += 1;
        if (n === 1) throw new AiUnavailableError('http_server', 503);
        return { ok: true };
      }),
      spyOn(failoverMod, 'failoverAllowed').mockReturnValue(true),
    );
    const events: failoverMod.FailoverEventInput[] = [];
    spies.push(spyOn(failoverMod, 'recordFailover').mockImplementation((e) => void events.push(e)));
    const r = await runTool(ctx, call);
    expect(r.cfg.model).toBe(`${model}-b`);
    const out = await rows();
    expect(out.map((x) => [x.attempt, x.status, x.slotRole])).toEqual([
      [1, 'error', 'primary'],
      [2, 'ok', 'backup'],
    ]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      failureKind: 'http_server',
      httpStatus: 503,
      outcome: 'recovered',
    });
  });

  it('records an exhausted event when every candidate fails', async () => {
    useChain(cand('a'), cand('b', 'backup'));
    spies.push(
      spyOn(clientMod, 'callTool').mockRejectedValue(new AiUnavailableError('timeout')),
      spyOn(failoverMod, 'failoverAllowed').mockReturnValue(true),
    );
    const events: failoverMod.FailoverEventInput[] = [];
    spies.push(spyOn(failoverMod, 'recordFailover').mockImplementation((e) => void events.push(e)));
    await expect(runTool(ctx, call)).rejects.toMatchObject({ reason: 'timeout' });
    expect((await rows()).map((x) => x.attempt)).toEqual([1, 2]);
    expect(events.map((e) => e.outcome)).toEqual(['exhausted', 'exhausted']);
  });

  it('skips a candidate the breaker refuses and reports the outcome to it', async () => {
    const open = { ...cand('a'), cfg: { ...cfgOf('a'), slotId: 'slot-open' } };
    useChain(open, cand('b', 'backup'));
    const report = spyOn(breakerMod, 'breakerReport');
    const fn = spyOn(clientMod, 'callTool').mockResolvedValue({});
    spies.push(
      report,
      fn,
      spyOn(breakerMod, 'breakerAllow').mockImplementation((id) => id !== 'slot-open'),
    );
    const r = await runTool(ctx, call);
    expect(r.cfg.model).toBe(`${model}-b`);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(null, { ok: true });
    const [row, ...rest] = await rows();
    expect(rest).toHaveLength(0);
    expect(row.attempt).toBe(1);
  });

  it('throws AiUnavailableError when every breaker is open', async () => {
    useChain(cand('a'));
    spies.push(spyOn(breakerMod, 'breakerAllow').mockReturnValue(false));
    await expect(runTool(ctx, call)).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it('throws AiNotConfiguredError on an empty chain and AiQuotaError before any call', async () => {
    useChain();
    const fn = spyOn(clientMod, 'callTool');
    spies.push(fn);
    await expect(runTool(ctx, call)).rejects.toBeInstanceOf(AiNotConfiguredError);
    spies.push(
      spyOn(quotaMod, 'admitCall').mockRejectedValue(new quotaMod.AiQuotaError(new Date())),
    );
    await expect(runTool(ctx, call)).rejects.toBeInstanceOf(quotaMod.AiQuotaError);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('runStream', () => {
  const signal = () => new AbortController().signal;
  const req = {
    system: SECRET_PROMPT,
    messages: [{ role: 'user' as const, content: SECRET_PROMPT }],
  };
  async function drain(g: AsyncGenerator<unknown>) {
    const out: unknown[] = [];
    for await (const e of g) out.push(e);
    return out;
  }

  it('records usage from the usage event', async () => {
    useChain(cand('a'));
    spies.push(
      spyOn(streamMod, 'streamChat').mockImplementation(async function* () {
        yield { type: 'delta', text: SECRET_ANSWER } as const;
        yield { type: 'usage', usage: { inputTokens: 7, outputTokens: 3 } } as const;
        yield { type: 'done', finish: 'stop' } as const;
      }),
    );
    expect(await drain(runStream(ctx, req, { signal: signal() }))).toHaveLength(3);
    const [row] = await rows();
    expect(row).toMatchObject({ status: 'ok', attempt: 1, inputTokens: 7, outputTokens: 3 });
    expect(JSON.stringify(row)).not.toContain(SECRET_ANSWER);
  });

  it('fails over before the first delta but not after it', async () => {
    useChain(cand('a'), cand('b', 'backup'));
    let n = 0;
    spies.push(
      spyOn(failoverMod, 'failoverAllowed').mockReturnValue(true),
      spyOn(streamMod, 'streamChat').mockImplementation(async function* () {
        n += 1;
        if (n === 1) throw new AiUnavailableError('http_server', 502);
        yield { type: 'delta', text: 'x' } as const;
        throw new AiUnavailableError('network');
      }),
    );
    await expect(drain(runStream(ctx, req, { signal: signal() }))).rejects.toMatchObject({
      reason: 'network',
    });
    expect(n).toBe(2);
    expect((await rows()).map((x) => [x.attempt, x.failureKind])).toEqual([
      [1, 'http_server'],
      [2, 'network'],
    ]);
  });

  it('writes an aborted row when the caller aborts and skips the breaker', async () => {
    useChain(cand('a'));
    const report = spyOn(breakerMod, 'breakerReport');
    spies.push(
      report,
      spyOn(streamMod, 'streamChat').mockImplementation(async function* () {
        yield { type: 'delta', text: 'x' } as const;
        yield { type: 'delta', text: 'y' } as const;
      }),
    );
    const ac = new AbortController();
    const g = runStream(ctx, req, { signal: ac.signal });
    await g.next();
    ac.abort();
    await g.return(undefined);
    const [row] = await rows();
    expect(row).toMatchObject({ status: 'aborted', failureKind: null, attempt: 1 });
    expect(report).not.toHaveBeenCalled();
  });
});

describe('runStream abort errors', () => {
  const req = { system: 'x', messages: [{ role: 'user' as const, content: 'x' }] };

  it('records aborted without breaker report or failover when the stream throws after abort', async () => {
    useChain(cand('a'), cand('b', 'backup'));
    const report = spyOn(breakerMod, 'breakerReport');
    const recordHop = spyOn(failoverMod, 'recordFailover');
    const ac = new AbortController();
    let n = 0;
    spies.push(
      report,
      recordHop,
      spyOn(failoverMod, 'failoverAllowed').mockReturnValue(true),
      // biome-ignore lint/correctness/useYield: stream mock must fail before yielding any chunk
      spyOn(streamMod, 'streamChat').mockImplementation(async function* () {
        n += 1;
        ac.abort();
        throw new AiUnavailableError('network');
      }),
    );
    const g = runStream(ctx, req, { signal: ac.signal });
    await expect(g.next()).rejects.toBeInstanceOf(AiUnavailableError);
    expect(n).toBe(1);
    const found = await rows();
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ status: 'aborted', failureKind: null, httpStatus: null });
    expect(report).not.toHaveBeenCalled();
    expect(recordHop).not.toHaveBeenCalled();
  });

  it('keeps tokens of an aborted stream', async () => {
    useChain(cand('a'));
    const ac = new AbortController();
    spies.push(
      spyOn(streamMod, 'streamChat').mockImplementation(async function* () {
        yield { type: 'usage', usage: { inputTokens: 5, outputTokens: 2 } } as const;
        ac.abort();
        yield { type: 'done', finish: 'stop' } as const;
      }),
    );
    for await (const _ of runStream(ctx, req, { signal: ac.signal })) {
      // drain
    }
    const [row] = await rows();
    expect(row).toMatchObject({ status: 'aborted', inputTokens: 5, outputTokens: 2 });
  });
});

describe('runProviderTest', () => {
  it('calls the adapter directly and records a source=test row', async () => {
    const fn = spyOn(clientMod, 'callTool').mockImplementation((async (
      _cfg: unknown,
      call: { system: string },
    ) => ({
      ok: true,
      word: pingNonceOf(call.system),
    })) as never);
    spies.push(fn);
    const admit = spyOn(quotaMod, 'admitCall');
    spies.push(admit);
    const r = await runProviderTest(cfgOf('t'), 'task_draft');
    expect(r.ok).toBe(true);
    expect(admit).not.toHaveBeenCalled();
    const [row] = await rows();
    expect(row).toMatchObject({ source: 'test', status: 'ok', attempt: 1, slotRole: 'env' });
  });

  it('records the failure kind of a failed test', async () => {
    spies.push(
      spyOn(clientMod, 'callTool').mockRejectedValue(new AiUnavailableError('not_found', 404)),
    );
    const r = await runProviderTest(cfgOf('t'), 'task_draft');
    expect(r.ok).toBe(false);
    const [row] = await rows();
    expect(row).toMatchObject({
      source: 'test',
      status: 'error',
      failureKind: 'not_found',
      httpStatus: 404,
    });
  });
});
