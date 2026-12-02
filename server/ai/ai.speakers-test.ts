/**
 * "Uji" of the speaker-separation slot (`meeting_speakers`): one real recording sent to AssemblyAI
 * and answered as speaker-labelled utterances. The audio is passed straight through and never
 * stored by us; the ledger row carries timings and audio seconds only, never transcript text.
 */
import { logger } from '../logger';
import {
  AssemblyAiTranscriptError,
  type DiarizeOptions,
  type DiarizeResult,
  diarizeAssemblyAi,
} from './adapters/assemblyai.adapter';
import { AI_TEST_FAILURE_TEXT } from './ai.provider-test';
import { type AiFailure, AiUnavailableError, type ResolvedAi } from './ai.types';
import { recordUsage } from './ai.usage.record';

/** The separated transcript, or why the provider could not produce it. */
export type SpeakerTestOutcome =
  | ({ ok: true; latencyMs: number } & DiarizeResult)
  | {
      ok: false;
      latencyMs: number;
      failure: AiFailure | 'unexpected';
      reason: string;
      httpStatus?: number;
      /** AssemblyAI's own sentence when it finished the job with `status: error`. */
      providerError?: string;
    };

const UNEXPECTED_TEXT = 'Uji pemisah pembicara gagal karena kesalahan tak terduga';

function record(
  cfg: ResolvedAi,
  userId: string,
  latencyMs: number,
  failure: AiUnavailableError | null,
  audioSeconds: number | null,
): void {
  recordUsage({
    feature: 'meeting_speakers',
    slotId: cfg.slotId,
    slotRole: 'primary',
    adapter: cfg.adapter,
    model: cfg.model,
    source: 'test',
    userId,
    turnId: null,
    attempt: 1,
    status: failure ? 'error' : 'ok',
    failureKind: failure?.reason ?? null,
    httpStatus: failure?.httpStatus ?? null,
    latencyMs,
    usage: null,
    audioSeconds,
  });
}

/** Sends `audio` through the slot `cfg`; always resolves, failures become `ok: false` with a reason. */
export async function runSpeakerTest(
  cfg: ResolvedAi,
  audio: Blob,
  userId: string,
  opts: DiarizeOptions = {},
): Promise<SpeakerTestOutcome> {
  const started = Date.now();
  try {
    const result = await diarizeAssemblyAi(cfg, { audio }, opts);
    const latencyMs = Date.now() - started;
    record(cfg, userId, latencyMs, null, result.durationSeconds);
    return { ok: true, latencyMs, ...result };
  } catch (err) {
    const latencyMs = Date.now() - started;
    if (!(err instanceof AiUnavailableError)) {
      logger.warn(
        { slotId: cfg.slotId, err: err instanceof Error ? err.name : 'unknown' },
        'speaker separation test failed unexpectedly',
      );
      return { ok: false, latencyMs, failure: 'unexpected', reason: UNEXPECTED_TEXT };
    }
    record(cfg, userId, latencyMs, err, null);
    return {
      ok: false,
      latencyMs,
      failure: err.reason,
      reason: AI_TEST_FAILURE_TEXT[err.reason],
      ...(err.httpStatus ? { httpStatus: err.httpStatus } : {}),
      ...(err instanceof AssemblyAiTranscriptError ? { providerError: err.providerError } : {}),
    };
  }
}
