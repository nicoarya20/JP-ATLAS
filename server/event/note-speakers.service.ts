/**
 * Stage 2 of a meeting recording: speaker separation (`meeting_speakers`, AssemblyAI) on the whole
 * file after the plain text exists. Success stores the utterances; failure stores a code and keeps
 * the plain text. Logs carry ids, counts, latency and codes, never the transcript or a key.
 */
import { AiQuotaError } from '../ai/ai.quota';
import { AI_QUOTA_CODE } from '../ai/ai.respond';
import { AiNotConfiguredError } from '../ai/ai.run';
import { diarizeAudio } from '../ai/ai.run.diarize';
import { AiUnavailableError } from '../ai/ai.types';
import { MEETING_AI_CODES } from '../ai/meeting.limits';
import { logger } from '../logger';
import { SPEAKER_ERRORS, speakersWaitMs } from './note-speakers.format';
import * as repo from './note-speakers.repo';

/** Which row the job writes to and the start time it claimed it with (see `note-speakers.repo.ts`). */
export type SeparationJob = { eventId: string; sourceId: string; userId: string; startedAt: Date };

/**
 * The stored recording; `language` is the ISO 639-1 code the plain text was made with, and
 * `durationSeconds` (when known) scales how long the provider is waited for.
 */
export type SeparationAudio = {
  bytes: Uint8Array;
  mime: string;
  language: string;
  durationSeconds: number | null;
};

/** The code a failed separation is shown with. */
function codeOf(err: unknown): string {
  if (err instanceof AiQuotaError) return AI_QUOTA_CODE;
  if (err instanceof AiNotConfiguredError) return MEETING_AI_CODES.disabled;
  if (err instanceof AiUnavailableError) return MEETING_AI_CODES.unavailable;
  return SPEAKER_ERRORS.failed;
}

/**
 * Log fields for an error near transcript text: its name and the driver's own message (e.g. a
 * Postgres error). Not the error itself, whose query message carries the parameters (the text).
 */
export function safeErrFields(e: unknown): { errName: string; cause: string | null } {
  return {
    errName: e instanceof Error ? e.name : 'unknown',
    cause: e instanceof Error && e.cause instanceof Error ? e.cause.message : null,
  };
}

/** Separates one recording by speaker and records the outcome on its row; never throws. */
export async function runSpeakerSeparation(
  job: SeparationJob,
  audio: SeparationAudio,
): Promise<void> {
  const { eventId, sourceId } = job;
  const started = performance.now();
  try {
    const r = await diarizeAudio(
      { feature: 'meeting_speakers', userId: job.userId, source: 'feature' },
      {
        audio: new Blob([audio.bytes as BlobPart], { type: audio.mime }),
        language: audio.language,
      },
      { maxWaitMs: speakersWaitMs(audio.durationSeconds) },
    );
    const stored = await repo.setSpeakersDone(sourceId, job.startedAt, {
      utterances: r.utterances,
      speakerCount: r.speakerCount,
    });
    logger.info(
      {
        eventId,
        sourceId,
        speakers: r.speakerCount,
        utterances: r.utterances.length,
        stored,
        ms: Math.round(performance.now() - started),
      },
      'meeting recording separated by speaker',
    );
  } catch (err) {
    const code = codeOf(err);
    if (code === SPEAKER_ERRORS.failed) {
      logger.error(
        { ...safeErrFields(err), eventId, sourceId, code },
        'meeting speaker separation failed',
      );
    } else {
      logger.warn({ eventId, sourceId, code }, 'meeting speaker separation failed');
    }
    try {
      await repo.setSpeakersFailed(sourceId, job.startedAt, code);
    } catch (dbErr) {
      logger.error(
        { ...safeErrFields(dbErr), eventId, sourceId },
        'failed to mark speaker separation failed',
      );
    }
  }
}
