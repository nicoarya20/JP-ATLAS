/**
 * Background work of a meeting recording, in this process: stage 1 plain text (`meeting_audio`,
 * Groq), then, when a `meeting_speakers` slot is set up, stage 2 speaker separation on the same
 * file. Every job is tracked so tests (and shutdown) can wait for it. Logs carry ids, sizes,
 * latency and status, never the transcript, the file name or a participant name.
 */
import { AiQuotaError } from '../ai/ai.quota';
import { AI_QUOTA_CODE } from '../ai/ai.respond';
import { AiNotConfiguredError } from '../ai/ai.run';
import { diarizeAudio, isSpeakerSeparationAvailable } from '../ai/ai.run.diarize';
import { transcribeAudio } from '../ai/ai.run.transcribe';
import { AiUnavailableError } from '../ai/ai.types';
import { MEETING_AI_CODES, MEETING_TITLE_MAX } from '../ai/meeting.limits';
import { logger } from '../logger';
import { loadParticipants } from './events.participants';
import {
  estimatedAudioSeconds,
  GROQ_MAX_AUDIO_BYTES,
  NOTE_AUDIO_TIMEOUT_MS,
  NOTE_AUDIO_TYPES,
} from './note-recordings.storage';
import type { Access } from './note-sources.access';
import * as repo from './note-sources.repo';
import { speakersWaitMs } from './note-speakers.format';
import * as speakersRepo from './note-speakers.repo';
import {
  runSpeakerSeparation,
  type SeparationAudio,
  type SeparationJob,
  safeErrFields,
} from './note-speakers.service';

export const RECORDING_ERRORS = {
  tooLarge: 'AUDIO_TOO_LARGE',
  failed: 'TRANSCRIBE_FAILED',
} as const;
/** Refusal code of an upload over Groq's limit while no `meeting_speakers` slot is set up. */
export const SPEAKERS_REQUIRED_CODE = 'SPEAKERS_REQUIRED';
const PROMPT_MAX = 800;
/** Spoken language of the meetings; both stages are asked for it. */
export const RECORDING_LANGUAGE = 'id';

/** Background jobs still running; tests await them through `settleRecordings`. */
const inFlight = new Set<Promise<void>>();

/** Tracks a background job until it settles; the job must not reject. */
export function track(job: Promise<void>): void {
  const tracked = job.finally(() => inFlight.delete(tracked));
  inFlight.add(tracked);
}

/** Resolves when every background job has finished (a test hook, also usable at shutdown). */
export async function settleRecordings(): Promise<void> {
  while (inFlight.size > 0) await Promise.allSettled([...inFlight]);
}

/** The spelling hint for the model: event title and the guests' names, cut to `PROMPT_MAX`. */
export async function promptFor(a: Access): Promise<string> {
  const names = (await loadParticipants(a.row.id)).map((p) => p.name).filter(Boolean);
  const title = a.row.title.slice(0, MEETING_TITLE_MAX);
  const text = names.length ? `${title}. Peserta: ${names.join(', ')}` : title;
  return text.slice(0, PROMPT_MAX);
}

/** The error code a failed transcription (whole file or live piece) is shown with. */
export function codeOf(err: unknown): string {
  if (err instanceof AiQuotaError) return AI_QUOTA_CODE;
  if (err instanceof AiNotConfiguredError) return MEETING_AI_CODES.disabled;
  if (err instanceof AiUnavailableError) {
    return err.reason === 'too_large' ? RECORDING_ERRORS.tooLarge : MEETING_AI_CODES.unavailable;
  }
  return RECORDING_ERRORS.failed;
}

/**
 * Stage 1: transcribes one stored recording and records the outcome; never throws. Returns the
 * separation start time (and the audio length) when stage 2 was set `pending` with the text, else null.
 */
async function runTranscription(
  a: Access,
  sourceId: string,
  bytes: Uint8Array,
  mime: string,
): Promise<{ startedAt: Date; durationSeconds: number | null } | null> {
  const eventId = a.row.id;
  const started = performance.now();
  try {
    const ext = Object.entries(NOTE_AUDIO_TYPES).find(([, m]) => m === mime)?.[0] ?? 'bin';
    const r = await transcribeAudio(
      { feature: 'meeting_audio', userId: a.principal.id, source: 'feature' },
      {
        audio: new Blob([bytes as BlobPart], { type: mime }),
        filename: `rekaman.${ext}`,
        language: RECORDING_LANGUAGE,
        prompt: await promptFor(a),
        timeoutMs: NOTE_AUDIO_TIMEOUT_MS,
      },
    );
    const speakersStartedAt = (await isSpeakerSeparationAvailable()) ? new Date() : null;
    const durationSeconds = r.durationSeconds === null ? null : Math.round(r.durationSeconds);
    await repo.setAudioDone(
      sourceId,
      {
        transcript: r.text,
        durationSeconds,
        language: RECORDING_LANGUAGE,
      },
      speakersStartedAt,
    );
    logger.info(
      {
        eventId,
        sourceId,
        length: r.text.length,
        speakers: speakersStartedAt !== null,
        ms: Math.round(performance.now() - started),
      },
      'meeting recording transcribed',
    );
    return speakersStartedAt && { startedAt: speakersStartedAt, durationSeconds };
  } catch (err) {
    const code = codeOf(err);
    if (code === RECORDING_ERRORS.failed) {
      logger.error(
        { ...safeErrFields(err), eventId, sourceId, code },
        'meeting recording transcription failed',
      );
    } else {
      logger.warn({ eventId, sourceId, code }, 'meeting recording transcription failed');
    }
    try {
      await repo.setAudioFailed(sourceId, code);
    } catch (dbErr) {
      logger.error({ err: dbErr, eventId, sourceId }, 'failed to mark meeting recording as failed');
    }
    return null;
  }
}

/**
 * A recording over Groq's limit: one AssemblyAI call gives the speakers and the text (the
 * utterances joined line by line); records the outcome on the row and never throws.
 */
async function runDiarizedTranscription(
  a: Access,
  sourceId: string,
  bytes: Uint8Array,
  mime: string,
): Promise<void> {
  const eventId = a.row.id;
  const started = performance.now();
  const startedAt = new Date();
  try {
    const r = await diarizeAudio(
      { feature: 'meeting_speakers', userId: a.principal.id, source: 'feature' },
      { audio: new Blob([bytes as BlobPart], { type: mime }), language: RECORDING_LANGUAGE },
      { maxWaitMs: speakersWaitMs(estimatedAudioSeconds(bytes.byteLength)) },
    );
    const durationSeconds = r.durationSeconds === null ? null : Math.round(r.durationSeconds);
    const transcript = r.utterances
      .map((u) => u.text.trim())
      .filter(Boolean)
      .join('\n');
    await repo.setAudioDone(
      sourceId,
      { transcript, durationSeconds, language: RECORDING_LANGUAGE },
      startedAt,
    );
    await speakersRepo.setSpeakersDone(sourceId, startedAt, {
      utterances: r.utterances,
      speakerCount: r.speakerCount,
    });
    logger.info(
      {
        eventId,
        sourceId,
        length: transcript.length,
        speakers: r.speakerCount,
        ms: Math.round(performance.now() - started),
      },
      'meeting recording transcribed by speaker separation only',
    );
  } catch (err) {
    const code = codeOf(err);
    if (code === RECORDING_ERRORS.failed) {
      logger.error(
        { ...safeErrFields(err), eventId, sourceId, code },
        'meeting recording transcription failed',
      );
    } else {
      logger.warn({ eventId, sourceId, code }, 'meeting recording transcription failed');
    }
    try {
      await repo.setAudioFailed(sourceId, code);
    } catch (dbErr) {
      logger.error({ err: dbErr, eventId, sourceId }, 'failed to mark meeting recording as failed');
    }
  }
}

/**
 * Starts the background work: the plain text, then speaker separation if it is set up. A file over
 * Groq's limit (`GROQ_MAX_AUDIO_BYTES`) skips Groq and goes to the separation slot alone.
 */
export function startTranscription(
  a: Access,
  sourceId: string,
  bytes: Uint8Array,
  mime: string,
): void {
  if (bytes.byteLength > GROQ_MAX_AUDIO_BYTES) {
    track(runDiarizedTranscription(a, sourceId, bytes, mime));
    return;
  }
  track(
    (async () => {
      const stage1 = await runTranscription(a, sourceId, bytes, mime);
      if (!stage1) return;
      const { startedAt, durationSeconds } = stage1;
      await runSpeakerSeparation(
        { eventId: a.row.id, sourceId, userId: a.principal.id, startedAt },
        { bytes, mime, language: RECORDING_LANGUAGE, durationSeconds },
      );
    })(),
  );
}

/** Starts stage 2 alone on a row already claimed with `claimSpeakers` (retry, live finish). */
export function startSpeakerSeparation(job: SeparationJob, audio: SeparationAudio): void {
  track(runSpeakerSeparation(job, audio));
}
