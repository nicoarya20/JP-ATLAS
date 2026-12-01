/**
 * Recordings of the meeting (05-events voice): store the raw audio, answer 202 at once and
 * transcribe in the background, in this process. The transcript is only kept on the source row;
 * the client puts it in the editor and saves through `PUT /note`. Logs carry ids, sizes, latency
 * and status, never the transcript, the file name or a participant name.
 */
import { canManageEvent } from '../access/event.policy';
import type { Principal } from '../access/types';
import { AiQuotaError } from '../ai/ai.quota';
import { isMeetingAudioAvailable } from '../ai/ai.resolve';
import { AI_QUOTA_CODE, aiFailureResponse } from '../ai/ai.respond';
import { AiNotConfiguredError } from '../ai/ai.run';
import { transcribeAudio } from '../ai/ai.run.transcribe';
import { AiUnavailableError } from '../ai/ai.types';
import { MEETING_AI_CODES, MEETING_TITLE_MAX } from '../ai/meeting.limits';
import { logger } from '../logger';
import { storageEnabled } from '../storage';
import { loadParticipants } from './events.participants';
import { refuse } from './events.validate';
import {
  forgetError,
  type RecordingView,
  rememberError,
  toRecordingView,
} from './note-recordings.dto';
import {
  audioKey,
  NOTE_AUDIO_MAX_BYTES,
  NOTE_AUDIO_MAX_PER_EVENT,
  NOTE_AUDIO_STUCK_MS,
  NOTE_AUDIO_TIMEOUT_MS,
  NOTE_AUDIO_TYPES,
  sniffAudio,
} from './note-recordings.storage';
import {
  type Access,
  type Failure,
  forView,
  forWrite,
  gateRate,
  ok,
  pmFail,
  type Result,
  raw,
  subject,
} from './note-sources.access';
import * as repo from './note-sources.repo';
import { deleteRawAfterFor, dropRaw, readRaw, writeRaw } from './note-sources.storage';

export const RECORDING_ERRORS = {
  tooLarge: 'AUDIO_TOO_LARGE',
  failed: 'TRANSCRIBE_FAILED',
} as const;
const PROMPT_MAX = 800;
const LANGUAGE = 'id';

const MESSAGES = {
  fileRequired: 'Pilih rekaman rapat untuk diunggah.',
  consent: 'Konfirmasi dulu bahwa semua peserta rapat setuju direkam.',
  tooLarge:
    'Ukuran rekaman maksimal 25 MB. Potong rekamannya atau kecilkan kualitasnya, lalu coba lagi.',
  badType: 'Format rekaman harus MP3, M4A, WAV, WebM, OGG, atau FLAC.',
  limit: 'Jumlah rekaman acara ini sudah mencapai batas. Hapus salah satu dulu.',
  pending: 'Rekaman ini masih diubah jadi teks. Tunggu sebentar, lalu coba lagi.',
} as const;

/** Background jobs still running; tests await them through `settleRecordings`. */
const inFlight = new Set<Promise<void>>();

/** Resolves when every background transcription has finished (a test hook, also usable at shutdown). */
export async function settleRecordings(): Promise<void> {
  await Promise.allSettled([...inFlight]);
}

/** Storage and speech-to-text switched on; checked before anything is validated or stored. */
async function gateServices(): Promise<Failure | null> {
  if (!storageEnabled()) return pmFail('STORAGE_DISABLED');
  if (await isMeetingAudioAvailable()) return null;
  const r = aiFailureResponse('disabled');
  return { ok: false, http: r.http, body: r.body };
}

/** The spelling hint for the model: event title and the guests' names, cut to `PROMPT_MAX`. */
async function promptFor(a: Access): Promise<string> {
  const names = (await loadParticipants(a.row.id)).map((p) => p.name).filter(Boolean);
  const title = a.row.title.slice(0, MEETING_TITLE_MAX);
  const text = names.length ? `${title}. Peserta: ${names.join(', ')}` : title;
  return text.slice(0, PROMPT_MAX);
}

/** The error code a failed transcription is shown with. */
function codeOf(err: unknown): string {
  if (err instanceof AiQuotaError) return AI_QUOTA_CODE;
  if (err instanceof AiNotConfiguredError) return MEETING_AI_CODES.disabled;
  if (err instanceof AiUnavailableError) {
    return err.reason === 'too_large' ? RECORDING_ERRORS.tooLarge : MEETING_AI_CODES.unavailable;
  }
  return RECORDING_ERRORS.failed;
}

/** Transcribes one stored recording and records the outcome; never throws. */
async function runTranscription(a: Access, sourceId: string, bytes: Uint8Array, mime: string) {
  const eventId = a.row.id;
  const started = performance.now();
  try {
    const ext = Object.entries(NOTE_AUDIO_TYPES).find(([, m]) => m === mime)?.[0] ?? 'bin';
    const r = await transcribeAudio(
      { feature: 'meeting_audio', userId: a.principal.id, source: 'feature' },
      {
        audio: new Blob([bytes as BlobPart], { type: mime }),
        filename: `rekaman.${ext}`,
        language: LANGUAGE,
        prompt: await promptFor(a),
        timeoutMs: NOTE_AUDIO_TIMEOUT_MS,
      },
    );
    await repo.setAudioDone(sourceId, {
      transcript: r.text,
      durationSeconds: r.durationSeconds === null ? null : Math.round(r.durationSeconds),
      language: LANGUAGE,
    });
    logger.info(
      { eventId, sourceId, length: r.text.length, ms: Math.round(performance.now() - started) },
      'meeting recording transcribed',
    );
  } catch (err) {
    const code = codeOf(err);
    rememberError(sourceId, code);
    if (code === RECORDING_ERRORS.failed) {
      logger.error({ err, eventId, sourceId, code }, 'meeting recording transcription failed');
    } else {
      logger.warn({ eventId, sourceId, code }, 'meeting recording transcription failed');
    }
    try {
      await repo.setResult(sourceId, 'failed');
    } catch (dbErr) {
      logger.error({ err: dbErr, eventId, sourceId }, 'failed to mark meeting recording as failed');
    }
  }
}

/** Starts the transcription in the background and tracks it. */
function startInBackground(a: Access, sourceId: string, bytes: Uint8Array, mime: string): void {
  forgetError(sourceId);
  const job = runTranscription(a, sourceId, bytes, mime).finally(() => inFlight.delete(job));
  inFlight.add(job);
}

const viewOf = async (eventId: string, sourceId: string): Promise<RecordingView> => {
  const row = await repo.getSource(eventId, sourceId, 'audio');
  if (!row) throw new Error(`Meeting recording ${sourceId} vanished`);
  return toRecordingView(row);
};

/** Upload: validate, store the raw audio, then answer while the transcription runs. */
export async function uploadRecording(
  p: Principal,
  eventId: string,
  file: unknown,
  consent: unknown,
): Promise<Result<{ source: RecordingView }>> {
  const access = await forWrite(p, eventId, 'rekaman');
  if (!access.ok) return access;
  const off = await gateServices();
  if (off) return off;
  if (String(consent) !== 'true') return raw(400, 'CONSENT_REQUIRED', MESSAGES.consent);
  if (!(file instanceof Blob) || file.size === 0)
    return raw(400, 'FILE_REQUIRED', MESSAGES.fileRequired);
  if (file.size > NOTE_AUDIO_MAX_BYTES) return raw(413, 'FILE_TOO_LARGE', MESSAGES.tooLarge);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = sniffAudio(bytes);
  if (!ext) return raw(415, 'UNSUPPORTED_MEDIA', MESSAGES.badType);
  if ((await repo.countForEvent(eventId, 'audio')) >= NOTE_AUDIO_MAX_PER_EVENT) {
    return raw(409, 'RECORDING_LIMIT', MESSAGES.limit);
  }
  const limited = gateRate(p.id);
  if (limited) return limited;

  const key = audioKey(eventId, p.id, ext);
  const mime = NOTE_AUDIO_TYPES[ext];
  await writeRaw(key, bytes, mime);
  const now = new Date();
  let sourceId: string;
  try {
    sourceId = await repo.insertAudio({
      eventId,
      storageKey: key,
      mime,
      byteSize: bytes.byteLength,
      uploadedBy: p.id,
      deleteRawAfter: deleteRawAfterFor(now),
      consentConfirmedAt: now,
    });
  } catch (err) {
    await dropRaw(key);
    throw new Error(
      `Failed to record meeting recording for event ${eventId}: ${(err as Error).message}`,
    );
  }
  logger.info({ eventId, sourceId, bytes: bytes.byteLength, mime }, 'meeting recording stored');
  startInBackground(access.value, sourceId, bytes, mime);
  return ok({ source: await viewOf(eventId, sourceId) });
}

/**
 * Retry: transcribe the stored raw audio again. A `pending` row is refused while its job may still
 * run; past `NOTE_AUDIO_STUCK_MS` it died and the retry may take it over (conditional claim, so of
 * two racing retries only one starts).
 */
export async function retryRecording(
  p: Principal,
  eventId: string,
  sourceId: string,
): Promise<Result<{ source: RecordingView }>> {
  const access = await forWrite(p, eventId, 'rekaman');
  if (!access.ok) return access;
  const src = await repo.getSource(eventId, sourceId, 'audio');
  if (!src) return pmFail('NOT_FOUND');
  if (!src.storageKey) return pmFail('RAW_DELETED');
  const seen = toRecordingView(src);
  if (seen.status === 'pending' && !seen.stale) {
    return pmFail('WRONG_STATE', MESSAGES.pending);
  }
  const off = await gateServices();
  if (off) return off;
  const limited = gateRate(p.id);
  if (limited) return limited;
  if (!(await repo.claimForRead(eventId, sourceId, NOTE_AUDIO_STUCK_MS))) {
    return pmFail('WRONG_STATE', MESSAGES.pending);
  }
  const bytes = await readRaw(src.storageKey);
  if (!bytes) {
    await repo.setResult(sourceId, 'failed');
    return pmFail('RAW_DELETED');
  }
  startInBackground(access.value, sourceId, bytes, src.mime);
  return ok({ source: await viewOf(eventId, sourceId) });
}

export async function listRecordings(
  p: Principal,
  eventId: string,
): Promise<Result<{ items: RecordingView[] }>> {
  const access = await forView(p, eventId);
  if (!access.ok) return access;
  const now = Date.now();
  const rows = await repo.listSources(eventId, 'audio');
  return ok({ items: rows.map((r) => toRecordingView(r, now)) });
}

/** One recording, for polling while it is transcribed. */
export async function getRecording(
  p: Principal,
  eventId: string,
  sourceId: string,
): Promise<Result<{ source: RecordingView }>> {
  const access = await forView(p, eventId);
  if (!access.ok) return access;
  const src = await repo.getSource(eventId, sourceId, 'audio');
  return src ? ok({ source: toRecordingView(src) }) : pmFail('NOT_FOUND');
}

/** Delete by the uploader or a manager of the event: object first (fail-soft), then the row. */
export async function removeRecording(
  p: Principal,
  eventId: string,
  sourceId: string,
): Promise<Result<null>> {
  const access = await forView(p, eventId);
  if (!access.ok) return access;
  const src = await repo.getSource(eventId, sourceId, 'audio');
  if (!src) return pmFail('NOT_FOUND');
  if (src.uploadedBy !== p.id) {
    const d = canManageEvent(p, subject(access.value), access.value.membership);
    if (!d.ok) return pmFail(refuse(d.code).code);
  }
  if (src.storageKey && storageEnabled()) await dropRaw(src.storageKey, sourceId);
  await repo.deleteSource(sourceId);
  forgetError(sourceId);
  logger.info({ eventId, sourceId, actorId: p.id }, 'meeting recording deleted');
  return ok(null);
}
