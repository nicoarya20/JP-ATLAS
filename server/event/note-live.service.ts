/**
 * Live meeting recording ("Rekam rapat"): start (or resume) a session, store its pieces and parts
 * idempotently per (recording, kind, seq), and finish it. Pieces are turned into text in the
 * background as they arrive; the finish job assembles text and file (`note-live.assemble.ts`).
 */
import type { Principal } from '../access/types';
import { isMeetingAudioAvailable } from '../ai/ai.resolve';
import { aiFailureResponse } from '../ai/ai.respond';
import { logger } from '../logger';
import { storageEnabled } from '../storage';
import { missingSeqs, startLiveFinish, startPiece } from './note-live.assemble';
import {
  LIVE_DURATION_TOLERANCE_SECONDS,
  LIVE_MAX_DURATION_MS,
  LIVE_MIME_TYPES,
  LIVE_PART_MAX_BYTES,
  LIVE_PIECE_MAX_BYTES,
  type LiveFinishRequest,
  type LiveMissing,
} from './note-live.dto';
import * as liveRepo from './note-live.repo';
import { type RecordingView, toRecordingView } from './note-recordings.dto';
import {
  audioKey,
  NOTE_AUDIO_MAX_PER_EVENT,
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
} from './note-sources.access';
import type { NoteSourceRow } from './note-sources.dto';
import * as repo from './note-sources.repo';
import { deleteRawAfterFor, dropRaw, writeRaw } from './note-sources.storage';

/** All parts of one recording together; far above 3 h of audio at any browser bitrate. */
export const LIVE_PARTS_MAX_TOTAL_BYTES = 256 * 1024 * 1024;

const MESSAGES = {
  consent: 'Konfirmasi dulu bahwa semua peserta rapat setuju direkam.',
  limit: 'Jumlah rekaman acara ini sudah mencapai batas. Hapus salah satu dulu.',
  badType: 'Format rekaman harus WebM atau MP4. Coba pakai browser lain.',
  fileRequired: 'Potongan rekaman kosong. Kirim ulang potongannya.',
  pieceTooLarge: 'Potongan rekaman maksimal 5 MB.',
  partTooLarge: 'Bagian rekaman maksimal 2 MB.',
  totalTooLarge: 'Rekaman ini sudah terlalu besar. Hentikan rekamannya.',
  badStart: 'Waktu mulai potongan rekaman tidak valid.',
  notRecording: 'Rekaman ini sudah dihentikan, jadi tidak bisa ditambah lagi.',
  tooLong: 'Rekam rapat paling lama 3 jam. Hentikan rekamannya.',
  missing: 'Sebagian rekaman belum terkirim. Kirim ulang, atau selesaikan tanpa bagian itu.',
} as const;

const view = async (eventId: string, sourceId: string): Promise<RecordingView> => {
  const row = await repo.getSource(eventId, sourceId, 'audio');
  if (!row) throw new Error(`Live recording ${sourceId} vanished`);
  return toRecordingView(row);
};

/** `audio/webm;codecs=opus` → `audio/webm`, or null when it is not a live recording type. */
function liveMime(mime: unknown): string | null {
  const base =
    String(mime ?? '')
      .split(';')[0]
      ?.trim()
      .toLowerCase() ?? '';
  return (LIVE_MIME_TYPES as readonly string[]).includes(base) ? base : null;
}

/** Start a session, or resume the caller's open one of this event (`resumed`: answer 200). */
export async function startLive(
  p: Principal,
  eventId: string,
  body: { consent?: unknown; mime?: unknown },
): Promise<Result<{ source: RecordingView; resumed: boolean }>> {
  const access = await forWrite(p, eventId, 'rekaman');
  if (!access.ok) return access;
  if (!storageEnabled()) return pmFail('STORAGE_DISABLED');
  if (!(await isMeetingAudioAvailable())) {
    const r = aiFailureResponse('disabled');
    return raw(409, r.body.code, r.body.error);
  }
  if (body.consent !== true) return raw(400, 'CONSENT_REQUIRED', MESSAGES.consent);
  const mime = liveMime(body.mime);
  if (!mime) return raw(415, 'UNSUPPORTED_TYPE', MESSAGES.badType);
  const open = await liveRepo.openLiveFor(eventId, p.id);
  if (open) return ok({ source: await view(eventId, open), resumed: true });
  if ((await repo.countForEvent(eventId, 'audio')) >= NOTE_AUDIO_MAX_PER_EVENT) {
    return raw(409, 'LIMIT_REACHED', MESSAGES.limit);
  }
  const limited = gateRate(p.id);
  if (limited) return limited;
  const now = new Date();
  const sourceId = await liveRepo.insertLive({
    eventId,
    mime,
    uploadedBy: p.id,
    deleteRawAfter: deleteRawAfterFor(now),
    consentConfirmedAt: now,
  });
  if (!sourceId) {
    // A parallel start (second tab, double tap) opened it first: resume that one.
    const winner = await liveRepo.openLiveFor(eventId, p.id);
    if (!winner) throw new Error(`Live recording of event ${eventId} neither inserted nor open`);
    return ok({ source: await view(eventId, winner), resumed: true });
  }
  logger.info({ eventId, sourceId }, 'live meeting recording started');
  return ok({ source: await view(eventId, sourceId), resumed: false });
}

type Owned = { access: Access; row: NoteSourceRow };

/** The caller's own live row of a visible event; anything else answers 404. */
async function ownLive(p: Principal, eventId: string, sourceId: string): Promise<Result<Owned>> {
  const access = await forView(p, eventId);
  if (!access.ok) return access;
  const row = await repo.getSource(eventId, sourceId, 'audio');
  if (!row || row.uploadedBy !== p.id || row.origin !== 'live') return pmFail('NOT_FOUND');
  return ok({ access: access.value, row });
}

/** Checks shared by pieces and parts, after the idempotent repeat was answered. */
function gateChunk(row: NoteSourceRow): Failure | null {
  if (row.status !== 'recording') return raw(409, 'NOT_RECORDING', MESSAGES.notRecording);
  if (!storageEnabled()) return pmFail('STORAGE_DISABLED');
  return null;
}

/** One piece (multipart): stored, then turned into text in the background. `created` false = repeat. */
export async function putPiece(
  p: Principal,
  eventId: string,
  sourceId: string,
  seq: number,
  file: unknown,
  startMs: unknown,
): Promise<Result<{ seq: number; created: boolean }>> {
  const owned = await ownLive(p, eventId, sourceId);
  if (!owned.ok) return owned;
  const { row, access } = owned.value;
  if (await liveRepo.chunkExists(sourceId, 'piece', seq)) return ok({ seq, created: false });
  const refused = gateChunk(row);
  if (refused) return refused;
  const start = Number(startMs);
  if (!Number.isInteger(start) || start < 0) return raw(400, 'BAD_START', MESSAGES.badStart);
  if (start > LIVE_MAX_DURATION_MS) return raw(409, 'LIVE_TOO_LONG', MESSAGES.tooLong);
  if (!(file instanceof Blob) || file.size === 0) {
    return raw(400, 'FILE_REQUIRED', MESSAGES.fileRequired);
  }
  if (file.size > LIVE_PIECE_MAX_BYTES) return raw(413, 'FILE_TOO_LARGE', MESSAGES.pieceTooLarge);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = sniffAudio(bytes);
  if (!ext) return raw(415, 'UNSUPPORTED_TYPE', MESSAGES.badType);

  const key = audioKey(eventId, p.id, ext);
  await writeRaw(key, bytes, NOTE_AUDIO_TYPES[ext]);
  const id = await recordChunk({
    sourceId,
    kind: 'piece',
    seq,
    storageKey: key,
    byteSize: bytes.byteLength,
    startMs: start,
    status: 'pending',
  });
  if (!id) {
    await dropRaw(key, sourceId); // a parallel resend stored it first
    return ok({ seq, created: false });
  }
  startPiece(access, { id, sourceId, storageKey: key, mime: NOTE_AUDIO_TYPES[ext] }, bytes);
  return ok({ seq, created: true });
}

/**
 * Records a stored chunk (null when a parallel resend was first). When the row cannot be written,
 * its object is deleted (best effort, `dropRaw` logs a failure) so no object is left without a row.
 */
async function recordChunk(v: Parameters<typeof liveRepo.insertChunk>[0]): Promise<string | null> {
  try {
    return await liveRepo.insertChunk(v);
  } catch (err) {
    const { sourceId, kind, seq } = v;
    logger.warn({ sourceId, kind, seq }, 'live chunk row not stored, deleting its object');
    await dropRaw(v.storageKey, sourceId);
    throw new Error(
      `Failed to record live ${kind} ${seq} of ${sourceId}: ${(err as Error).message}`,
    );
  }
}

/** One part of the continuous recording (raw body); only part 0 is type-checked. */
export async function putPart(
  p: Principal,
  eventId: string,
  sourceId: string,
  seq: number,
  body: { declaredBytes: number; read: () => Promise<ArrayBuffer | null> },
): Promise<Result<null>> {
  const owned = await ownLive(p, eventId, sourceId);
  if (!owned.ok) return owned;
  if (await liveRepo.chunkExists(sourceId, 'part', seq)) return ok(null);
  const refused = gateChunk(owned.value.row);
  if (refused) return refused;
  // The declared length is checked before the body is read, the real one after.
  if (body.declaredBytes > LIVE_PART_MAX_BYTES) {
    return raw(413, 'FILE_TOO_LARGE', MESSAGES.partTooLarge);
  }
  const buf = await body.read();
  if (!buf || buf.byteLength === 0) return raw(400, 'FILE_REQUIRED', MESSAGES.fileRequired);
  if (buf.byteLength > LIVE_PART_MAX_BYTES) {
    return raw(413, 'FILE_TOO_LARGE', MESSAGES.partTooLarge);
  }
  const bytes = new Uint8Array(buf);
  if (seq === 0 && !sniffAudio(bytes)) return raw(415, 'UNSUPPORTED_TYPE', MESSAGES.badType);
  if ((await liveRepo.partBytes(sourceId)) + bytes.byteLength > LIVE_PARTS_MAX_TOTAL_BYTES) {
    return raw(413, 'FILE_TOO_LARGE', MESSAGES.totalTooLarge);
  }
  const key = audioKey(eventId, p.id, owned.value.row.mime === 'audio/mp4' ? 'm4a' : 'webm');
  await writeRaw(key, bytes, owned.value.row.mime);
  const id = await recordChunk({
    sourceId,
    kind: 'part',
    seq,
    storageKey: key,
    byteSize: bytes.byteLength,
    startMs: null,
    status: 'done',
  });
  if (!id) await dropRaw(key, sourceId);
  return ok(null);
}

/**
 * Finish: refuses while chunks are missing (unless `acceptGaps`), then leaves `recording` and
 * starts the finish job. A repeated finish answers the row as it is now.
 */
export async function finishLive(
  p: Principal,
  eventId: string,
  sourceId: string,
  body: LiveFinishRequest,
): Promise<Result<{ source: RecordingView }>> {
  const owned = await ownLive(p, eventId, sourceId);
  if (!owned.ok) return owned;
  const { row, access } = owned.value;
  if (row.status !== 'recording') return ok({ source: toRecordingView(row) });
  if (body.durationSeconds > LIVE_MAX_DURATION_MS / 1000 + LIVE_DURATION_TOLERANCE_SECONDS) {
    return raw(400, 'LIVE_TOO_LONG', MESSAGES.tooLong);
  }
  const chunks = await liveRepo.listChunks(sourceId);
  const seqs = (kind: 'piece' | 'part') => chunks.filter((c) => c.kind === kind).map((c) => c.seq);
  const missing: LiveMissing = {
    pieces: missingSeqs(seqs('piece'), body.pieces),
    parts: missingSeqs(seqs('part'), body.parts),
  };
  if ((missing.pieces.length || missing.parts.length) && !body.acceptGaps) {
    const fail = raw(409, 'CHUNKS_MISSING', MESSAGES.missing);
    return { ...fail, body: { ...fail.body, missing } };
  }
  const claimed = await liveRepo.claimFinish(sourceId, p.id, {
    durationSeconds: Math.round(body.durationSeconds),
    deleteRawAfter: deleteRawAfterFor(new Date()),
  });
  if (claimed) {
    logger.info(
      { eventId, sourceId, pieces: body.pieces, parts: body.parts, gaps: !!body.acceptGaps },
      'live meeting recording finishing',
    );
    startLiveFinish(access, sourceId, claimed);
  }
  return ok({ source: await view(eventId, sourceId) });
}

/** Deletes every chunk object of a recording; false when one could not be deleted (row kept). */
export async function dropChunkObjects(sourceId: string): Promise<boolean> {
  let all = true;
  for (const c of await liveRepo.chunkKeys(sourceId)) {
    if (await dropRaw(c.storageKey, sourceId)) await liveRepo.clearChunkKey(c.id);
    else all = false;
  }
  return all;
}
