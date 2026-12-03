/**
 * Recordings of the meeting (05-events voice): store the raw audio, answer 202 at once and
 * transcribe in the background (`note-recordings.jobs.ts`: plain text, then speaker separation
 * when it is set up). The transcript is only kept on the source row; the client puts it in the
 * editor and saves through `PUT /note`. Logs carry ids, sizes and status, never the transcript.
 */
import { canManageEvent } from '../access/event.policy';
import type { Principal } from '../access/types';
import { isMeetingAudioAvailable } from '../ai/ai.resolve';
import { isSpeakerSeparationAvailable } from '../ai/ai.run.diarize';
import { aiFailureResponse } from '../ai/ai.respond';
import { logger } from '../logger';
import { storageEnabled } from '../storage';
import { refuse } from './events.validate';
import { isFinishing, startLiveFinish } from './note-live.assemble';
import { dropChunkObjects } from './note-live.service';
import { type RecordingView, toRecordingView } from './note-recordings.dto';
import {
  RECORDING_ERRORS,
  RECORDING_LANGUAGE,
  SPEAKERS_REQUIRED_CODE,
  startSpeakerSeparation,
  startTranscription,
} from './note-recordings.jobs';
import {
  audioKey,
  GROQ_MAX_AUDIO_BYTES,
  GROQ_MAX_AUDIO_MB,
  NOTE_AUDIO_MAX_BYTES,
  NOTE_AUDIO_MAX_MB,
  NOTE_AUDIO_MAX_PER_EVENT,
  NOTE_AUDIO_STUCK_MS,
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
import type { NoteSourceRow } from './note-sources.dto';
import * as repo from './note-sources.repo';
import { deleteRawAfterFor, dropRaw, readRaw, writeRaw } from './note-sources.storage';
import { detachForSweep } from './note-sources.sweep.repo';
import { SPEAKER_ERRORS, speakersStuckMs } from './note-speakers.format';
import { claimSpeakers, setSpeakersFailed } from './note-speakers.repo';

const MESSAGES = {
  fileRequired: 'Pilih rekaman rapat untuk diunggah.',
  consent: 'Konfirmasi dulu bahwa semua peserta rapat setuju direkam.',
  tooLarge:
    `Ukuran rekaman maksimal ${NOTE_AUDIO_MAX_MB} MB. Potong rekamannya atau kecilkan kualitasnya, atau pakai Rekam rapat.`,
  needsSpeakers: `Rekaman di atas ${GROQ_MAX_AUDIO_MB} MB butuh slot AI Pemisah pembicara. Hubungi admin, atau pakai Rekam rapat.`,
  badType: 'Format rekaman harus MP3, M4A, WAV, WebM, OGG, atau FLAC.',
  limit: 'Jumlah rekaman acara ini sudah mencapai batas. Hapus salah satu dulu.',
  pending: 'Rekaman ini masih diubah jadi teks. Tunggu sebentar, lalu coba lagi.',
  recording: 'Rekaman ini masih berjalan. Hentikan dulu, lalu coba lagi.',
} as const;

/** Storage and speech-to-text switched on; checked before anything is validated or stored. */
async function gateServices(): Promise<Failure | null> {
  if (!storageEnabled()) return pmFail('STORAGE_DISABLED');
  if (await isMeetingAudioAvailable()) return null;
  const r = aiFailureResponse('disabled');
  return { ok: false, http: r.http, body: r.body };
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
  // Over Groq's limit the file goes to AssemblyAI alone; without that slot refuse before storing.
  if (file.size > GROQ_MAX_AUDIO_BYTES && !(await isSpeakerSeparationAvailable())) {
    return raw(409, SPEAKERS_REQUIRED_CODE, MESSAGES.needsSpeakers);
  }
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
  startTranscription(access.value, sourceId, bytes, mime);
  return ok({ source: await viewOf(eventId, sourceId) });
}

/**
 * Retry: transcribe the stored raw audio again. A `pending` row is refused while its job may still
 * run; past `NOTE_AUDIO_STUCK_MS` it died and the retry may take it over (conditional claim, so of
 * two racing retries only one starts). A transcribed row whose speaker separation failed only runs
 * the separation again; a live row runs its finish job again (`note-live.assemble.ts`).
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
  if (src.status === 'recording') return pmFail('WRONG_STATE', MESSAGES.recording);
  const live = src.origin === 'live';
  if (!src.storageKey && !live) return pmFail('RAW_DELETED');
  const seen = toRecordingView(src);
  const separating = seen.speakers?.status === 'pending' && !seen.speakers.stale;
  if ((seen.status === 'pending' && !seen.stale) || separating) {
    return pmFail('WRONG_STATE', MESSAGES.pending);
  }
  const off = await gateServices();
  if (off) return off;
  const limited = gateRate(p.id);
  if (limited) return limited;
  // Transcribed, separation failed or died (stale): only the separation runs again.
  const speakersAgain = seen.speakers?.status === 'failed' || seen.speakers?.stale === true;
  if (seen.status === 'done' && speakersAgain && src.storageKey) {
    return retrySpeakers(access.value, sourceId, src);
  }
  // A finish job still running here (past the stale window) keeps the row; no second job.
  if (live && isFinishing(sourceId)) return pmFail('WRONG_STATE', MESSAGES.pending);
  const claim = await repo.claimForRead(eventId, sourceId, NOTE_AUDIO_STUCK_MS);
  if (!claim) return pmFail('WRONG_STATE', MESSAGES.pending);
  if (live) {
    // The finish job again: retry what is left of the pieces, join parts still stored, separate.
    startLiveFinish(access.value, sourceId, claim);
    return ok({ source: await viewOf(eventId, sourceId) });
  }
  if (!src.storageKey) return pmFail('RAW_DELETED');
  const bytes = await readRaw(src.storageKey);
  if (!bytes) {
    await repo.setAudioFailed(sourceId, RECORDING_ERRORS.failed);
    return pmFail('RAW_DELETED');
  }
  startTranscription(access.value, sourceId, bytes, src.mime);
  return ok({ source: await viewOf(eventId, sourceId) });
}

/** Speaker separation alone, on a transcribed recording whose separation failed; the text stays. */
async function retrySpeakers(
  a: Access,
  sourceId: string,
  src: Pick<NoteSourceRow, 'storageKey' | 'mime' | 'language' | 'durationSeconds'>,
): Promise<Result<{ source: RecordingView }>> {
  const { mime, language, durationSeconds } = src;
  const storageKey = src.storageKey as string;
  const eventId = a.row.id;
  const startedAt = await claimSpeakers(eventId, sourceId, speakersStuckMs(durationSeconds));
  if (!startedAt) return pmFail('WRONG_STATE', MESSAGES.pending);
  const bytes = await readRaw(storageKey);
  if (!bytes) {
    await setSpeakersFailed(sourceId, startedAt, SPEAKER_ERRORS.failed);
    return pmFail('RAW_DELETED');
  }
  startSpeakerSeparation(
    { eventId, sourceId, userId: a.principal.id, startedAt },
    { bytes, mime, language: language ?? RECORDING_LANGUAGE, durationSeconds },
  );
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

/**
 * Delete by the uploader or a manager of the event: objects first, then the row. When an object
 * cannot be deleted the row leaves the event and the sweep finishes it, so no object is orphaned.
 */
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
  let gone = true;
  if (storageEnabled()) {
    if (src.storageKey) gone = await dropRaw(src.storageKey, sourceId);
    // Chunks of a live recording (pieces not yet turned into text, parts not yet joined).
    if (src.origin === 'live') gone = (await dropChunkObjects(sourceId)) && gone;
  }
  if (gone) await repo.deleteSource(sourceId);
  else await detachForSweep(sourceId);
  logger.info({ eventId, sourceId, actorId: p.id, swept: !gone }, 'meeting recording deleted');
  return ok(null);
}
