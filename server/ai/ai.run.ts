/** The single entry point for AI calls: quota, failover chain, breaker, adapter and ledger. */
import { breakerAllow, breakerRelease, breakerReport } from './ai.breaker';
import { type ChainCandidate, resolveChain } from './ai.chain';
import { callTool } from './ai.client';
import { type FailoverEventInput, failoverAllowed, recordFailover } from './ai.failover';
import { admitCall } from './ai.quota';
import type { AiCallCtx } from './ai.run.types';
import { streamChat } from './ai.stream';
import type { ChatRequest, StreamEvent } from './ai.stream.types';
import {
  type AiFailure,
  AiUnavailableError,
  type AiUsage,
  type CallOptions,
  type ResolvedAi,
  type ToolCall,
} from './ai.types';
import { recordUsage } from './ai.usage.record';

export type { AiCallCtx, AiCallSource } from './ai.run.types';

/** The tool input the provider returned, the settings that produced it and the billed tokens. */
export type RunResult = { value: unknown; cfg: ResolvedAi; usage: AiUsage | null };

/** No provider is configured for the feature (the failover chain is empty). */
export class AiNotConfiguredError extends Error {
  constructor(readonly feature: AiCallCtx['feature']) {
    super(`AI is not configured for feature ${feature}`);
    this.name = 'AiNotConfiguredError';
  }
}

/** A hop away from a failed candidate, written once the final outcome of the request is known. */
export type Hop = Pick<
  FailoverEventInput,
  'fromSlotId' | 'toSlotId' | 'failureKind' | 'httpStatus'
> & {
  linked: boolean;
};

export function newHop(slotId: string | null, e: AiUnavailableError): Hop {
  return {
    fromSlotId: slotId,
    toSlotId: null,
    failureKind: e.reason,
    httpStatus: e.httpStatus,
    linked: false,
  };
}

/** Points the latest hop at the candidate that is about to be tried. */
export function linkHop(hops: Hop[], slotId: string | null): void {
  const prev = hops[hops.length - 1];
  if (prev && !prev.linked) {
    prev.toSlotId = slotId;
    prev.linked = true;
  }
}

export async function chainOrThrow(ctx: AiCallCtx): Promise<ChainCandidate[]> {
  await admitCall(ctx);
  const chain = await resolveChain(ctx.feature);
  if (chain.length === 0) throw new AiNotConfiguredError(ctx.feature);
  return chain;
}

export function ledger(
  ctx: AiCallCtx,
  cand: ChainCandidate,
  attempt: number,
  startedAt: number,
  usage: AiUsage | null,
  failure: { kind: AiFailure; httpStatus: number | null } | 'aborted' | null,
  audioSeconds: number | null = null,
): void {
  const failed = failure !== null && failure !== 'aborted';
  recordUsage({
    feature: ctx.feature,
    slotId: cand.cfg.slotId,
    slotRole: cand.slotRole,
    adapter: cand.cfg.adapter,
    model: cand.cfg.model,
    source: ctx.source,
    userId: ctx.userId,
    turnId: ctx.turnId ?? null,
    attempt,
    status: failure === 'aborted' ? 'aborted' : failed ? 'error' : 'ok',
    failureKind: failed ? failure.kind : null,
    httpStatus: failed ? failure.httpStatus : null,
    latencyMs: Math.round(performance.now() - startedAt),
    usage,
    audioSeconds,
  });
}

export function flushHops(
  ctx: AiCallCtx,
  hops: Hop[],
  outcome: FailoverEventInput['outcome'],
): void {
  for (const { linked: _linked, ...hop } of hops) {
    recordFailover({ feature: ctx.feature, turnId: ctx.turnId ?? null, ...hop, outcome });
  }
}

/** The error to throw when every candidate was skipped by an open breaker. */
export function allBrokenError(): AiUnavailableError {
  return new AiUnavailableError('breaker_open');
}

/** The provider failure in `err`; anything else is rethrown after freeing the slot's probe. */
export function failureOf(err: unknown, slotId: string | null): AiUnavailableError {
  if (err instanceof AiUnavailableError) return err;
  breakerRelease(slotId);
  throw err;
}

/** Runs one forced tool call for `ctx.feature`; throws `AiQuotaError`, `AiNotConfiguredError` or `AiUnavailableError`. */
export async function runTool(
  ctx: AiCallCtx,
  call: ToolCall,
  opts: CallOptions = {},
): Promise<RunResult> {
  const chain = await chainOrThrow(ctx);
  const hops: Hop[] = [];
  let last: AiUnavailableError | null = null;
  let attempt = 0;
  for (const cand of chain) {
    if (!breakerAllow(cand.cfg.slotId)) continue;
    linkHop(hops, cand.cfg.slotId);
    attempt += 1;
    const startedAt = performance.now();
    let usage: AiUsage | null = null;
    try {
      const value = await callTool(cand.cfg, call, (u) => (usage = u), opts);
      ledger(ctx, cand, attempt, startedAt, usage, null);
      breakerReport(cand.cfg.slotId, { ok: true });
      flushHops(ctx, hops, 'recovered');
      return { value, cfg: cand.cfg, usage };
    } catch (err) {
      const e = failureOf(err, cand.cfg.slotId);
      last = e;
      ledger(ctx, cand, attempt, startedAt, usage, { kind: e.reason, httpStatus: e.httpStatus });
      breakerReport(cand.cfg.slotId, { ok: false, kind: e.reason });
      if (!failoverAllowed(e.reason)) break;
      hops.push(newHop(cand.cfg.slotId, e));
    }
  }
  flushHops(ctx, hops, 'exhausted');
  throw last ?? allBrokenError();
}

/**
 * Streams one chat answer for `ctx.feature`; throws like `runTool`. Failover only happens before
 * the first delta. A stream the caller aborts (or stops reading) writes a ledger row with status
 * 'aborted' and no failureKind; it is not reported to the breaker and never fails over.
 */
export async function* runStream(
  ctx: AiCallCtx,
  req: ChatRequest,
  opts: CallOptions & { signal: AbortSignal },
): AsyncGenerator<StreamEvent> {
  const chain = await chainOrThrow(ctx);
  const hops: Hop[] = [];
  let last: AiUnavailableError | null = null;
  let attempt = 0;
  for (const cand of chain) {
    if (!breakerAllow(cand.cfg.slotId)) continue;
    linkHop(hops, cand.cfg.slotId);
    attempt += 1;
    const startedAt = performance.now();
    let usage: AiUsage | null = null;
    let sentDelta = false;
    let finished = false;
    try {
      for await (const ev of streamChat(cand.cfg, req, opts)) {
        if (ev.type === 'delta') sentDelta = true;
        if (ev.type === 'usage') usage = ev.usage;
        yield ev;
      }
      finished = true;
      if (opts.signal.aborted) {
        ledger(ctx, cand, attempt, startedAt, usage, 'aborted');
        breakerRelease(cand.cfg.slotId);
      } else {
        ledger(ctx, cand, attempt, startedAt, usage, null);
        breakerReport(cand.cfg.slotId, { ok: true });
        flushHops(ctx, hops, 'recovered');
      }
      return;
    } catch (err) {
      finished = true;
      if (opts.signal.aborted) {
        // Any error after an abort (a raw AbortError included) still owes its ledger row.
        ledger(ctx, cand, attempt, startedAt, usage, 'aborted');
        breakerRelease(cand.cfg.slotId);
        throw err;
      }
      const e = failureOf(err, cand.cfg.slotId);
      last = e;
      ledger(ctx, cand, attempt, startedAt, usage, { kind: e.reason, httpStatus: e.httpStatus });
      breakerReport(cand.cfg.slotId, { ok: false, kind: e.reason });
      if (sentDelta || !failoverAllowed(e.reason)) {
        flushHops(ctx, hops, 'exhausted');
        throw e;
      }
      hops.push(newHop(cand.cfg.slotId, e));
    } finally {
      // The consumer stopped reading (generator closed early): still write the attempt.
      if (!finished) {
        ledger(ctx, cand, attempt, startedAt, usage, 'aborted');
        breakerRelease(cand.cfg.slotId);
      }
    }
  }
  flushHops(ctx, hops, 'exhausted');
  throw last ?? allBrokenError();
}
