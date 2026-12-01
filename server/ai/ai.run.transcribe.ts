/**
 * Speech-to-text entry point (`meeting_audio`): quota, failover chain, breaker, adapter and ledger,
 * the same pipeline as `runTool` but with an audio upload instead of a tool call. Token caps do not
 * apply (an audio ledger row has no tokens); the per-feature daily call limit does.
 */
import {
  type TranscribeInput,
  type TranscribeResult,
  transcribeOpenAi,
} from './adapters/openai-transcription.adapter';
import { breakerAllow, breakerReport } from './ai.breaker';
import { failoverAllowed } from './ai.failover';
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

/** The recording to transcribe; `durationHintSeconds` bills the attempt when the provider reports no length. */
export type TranscribeRequest = TranscribeInput & { durationHintSeconds?: number | null };

/** The transcript, the billed length and the settings that produced it. */
export type TranscribeRun = { text: string; durationSeconds: number | null; cfg: ResolvedAi };

/**
 * Transcribes one recording for `ctx` (feature must be `meeting_audio`); throws `AiQuotaError`,
 * `AiNotConfiguredError` or `AiUnavailableError`. Each attempt writes one ledger row; a failed
 * attempt carries no audio seconds (nothing was billed).
 */
export async function transcribeAudio(
  ctx: AiCallCtx,
  req: TranscribeRequest,
): Promise<TranscribeRun> {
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
      const out: TranscribeResult = await transcribeOpenAi(cand.cfg, req);
      const seconds = out.durationSeconds ?? req.durationHintSeconds ?? null;
      ledger(ctx, cand, attempt, startedAt, null, null, seconds);
      breakerReport(cand.cfg.slotId, { ok: true });
      flushHops(ctx, hops, 'recovered');
      return { text: out.text, durationSeconds: seconds, cfg: cand.cfg };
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
