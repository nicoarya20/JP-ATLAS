/**
 * Speaker-separation entry point (`meeting_speakers`): quota, failover chain, breaker, adapter and
 * ledger, the same pipeline as `transcribeAudio` but through the AssemblyAI adapter (which waits up
 * to `DIARIZE_MAX_WAIT_MS` for one transcript). There is no env fallback: without a slot the feature
 * is off. The ledger carries audio seconds only, never transcript text.
 */
import {
  type DiarizeInput,
  type DiarizeOptions,
  type DiarizeResult,
  diarizeAssemblyAi,
} from './adapters/assemblyai.adapter';
import { breakerAllow, breakerReport } from './ai.breaker';
import { failoverAllowed } from './ai.failover';
import { resolveCandidates } from './ai.resolve';
import {
  allBrokenError,
  chainOrThrow,
  failureOf,
  flushHops,
  type Hop,
  ledger,
  linkHop,
  newHop,
} from './ai.run';
import type { AiCallCtx } from './ai.run.types';
import type { AiUnavailableError, ResolvedAi } from './ai.types';

/** The separated utterances and the settings that produced them. */
export type DiarizeRun = DiarizeResult & { cfg: ResolvedAi };

/** True when a usable `meeting_speakers` slot exists; without one recordings stay plain text. */
export async function isSpeakerSeparationAvailable(): Promise<boolean> {
  return (await resolveCandidates('meeting_speakers')).length > 0;
}

/**
 * Separates one recording by speaker for `ctx` (feature must be `meeting_speakers`); throws
 * `AiQuotaError`, `AiNotConfiguredError` or `AiUnavailableError`. Each attempt writes one ledger
 * row; a failed attempt carries no audio seconds.
 */
export async function diarizeAudio(
  ctx: AiCallCtx,
  input: DiarizeInput,
  opts: DiarizeOptions = {},
): Promise<DiarizeRun> {
  const chain = await chainOrThrow(ctx);
  const hops: Hop[] = [];
  let last: AiUnavailableError | null = null;
  let attempt = 0;
  for (const cand of chain) {
    if (!breakerAllow(cand.cfg.slotId)) continue;
    linkHop(hops, cand.cfg.slotId);
    attempt += 1;
    const startedAt = performance.now();
    try {
      const out = await diarizeAssemblyAi(cand.cfg, input, opts);
      ledger(ctx, cand, attempt, startedAt, null, null, out.durationSeconds);
      breakerReport(cand.cfg.slotId, { ok: true });
      flushHops(ctx, hops, 'recovered');
      return { ...out, cfg: cand.cfg };
    } catch (err) {
      const e = failureOf(err, cand.cfg.slotId);
      last = e;
      ledger(ctx, cand, attempt, startedAt, null, { kind: e.reason, httpStatus: e.httpStatus });
      breakerReport(cand.cfg.slotId, { ok: false, kind: e.reason });
      if (!failoverAllowed(e.reason)) break;
      hops.push(newHop(cand.cfg.slotId, e));
    }
  }
  flushHops(ctx, hops, 'exhausted');
  throw last ?? allBrokenError();
}
