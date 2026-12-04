/**
 * Assembly of a live meeting recording, in this process: each piece is turned into text as it
 * arrives (`meeting_audio`) and its object deleted; at finish the piece texts are joined in seq
 * order (overlap trimmed), the parts are joined byte-wise into one playable file, and speaker
 * separation runs on it when it is set up. Logs carry ids, sizes and codes, never text or keys.
 */
import { isSpeakerSeparationAvailable } from '../ai/ai.run.diarize';
import { transcribeAudio } from '../ai/ai.run.transcribe';
import { logger } from '../logger';
import { storage } from '../storage';
import { announceTranscriptReady } from './note-live.announce';
import * as liveRepo from './note-live.repo';
import {
  codeOf,
  promptFor,
  RECORDING_ERRORS,
  RECORDING_LANGUAGE,
  track,
} from './note-recordings.jobs';
import {
  audioKey,
  NOTE_AUDIO_TIMEOUT_MS,
  NOTE_AUDIO_TYPES,
  type NoteAudioExt,
  sniffAudio,
} from './note-recordings.storage';
import type { Access } from './note-sources.access';
import * as repo from './note-sources.repo';
import { dropRaw, readRaw } from './note-sources.storage';
import { settleFromSpeakers, startSpeakersOnly } from './note-speakers.repo';
import { runSpeakerSeparation, safeErrFields } from './note-speakers.service';

/** Overlap of a forced cut (~1 s of speech) is searched within this many words... */
const MAX_OVERLAP_WORDS = 8;
/** ...and needs at least this many, so one repeated word at a real boundary is kept. */
const MIN_OVERLAP_WORDS = 2;
/** Bytes read from the joined file to check its type. */
const SNIFF_BYTES = 64;
/** Upload part size of the joined file (S3 minimum for every part but the last). */
const JOIN_PART_SIZE = 5 * 1024 * 1024;

const normWord = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);

/** `next` without the words that repeat the end of `prev` (the overlap of a forced cut). Pure. */
export function trimOverlap(prev: string, next: string): string {
  const a = words(prev);
  const b = words(next);
  for (let k = Math.min(MAX_OVERLAP_WORDS, a.length, b.length); k >= MIN_OVERLAP_WORDS; k--) {
    const tail = a.slice(a.length - k).map(normWord);
    if (tail.every((w, i) => w !== '' && w === normWord(b[i] ?? ''))) return b.slice(k).join(' ');
  }
  return b.join(' ');
}

/** Piece texts (already in seq order) as one transcript, overlaps trimmed, blanks skipped. Pure. */
export function joinPieceTexts(texts: readonly string[]): string {
  let out = '';
  for (const t of texts) {
    const add = out ? trimOverlap(out, t) : words(t).join(' ');
    if (add) out = out ? `${out} ${add}` : add;
  }
  return out;
}

/** Numbers 0..count-1 not in `have`. Pure. */
export function missingSeqs(have: readonly number[], count: number): number[] {
  const got = new Set(have);
  return Array.from({ length: count }, (_, i) => i).filter((i) => !got.has(i));
}

/** The chunks numbered 0, 1, 2, ... without a gap (input in seq order). Pure. */
export function unbrokenRun<T extends { seq: number }>(sorted: readonly T[]): T[] {
  const run: T[] = [];
  for (const c of sorted) {
    if (c.seq !== run.length) break;
    run.push(c);
  }
  return run;
}

/** Piece jobs still running per recording; finish waits for them. */
const pieceJobs = new Map<string, Set<Promise<void>>>();
/** Recordings whose finish job runs in this process; a retry must not start a second one. */
const finishing = new Set<string>();

/** A retry (stale row) took the recording over from this finish job; it stops without writing. */
class ClaimLost extends Error {}

type Piece = { id: string; sourceId: string; storageKey: string; mime: string };

/** Turns one piece into text and deletes its object; never throws. */
async function transcribePiece(a: Access, piece: Piece, bytes: Uint8Array): Promise<void> {
  const { id, sourceId, storageKey } = piece;
  try {
    const ext = Object.entries(NOTE_AUDIO_TYPES).find(([, m]) => m === piece.mime)?.[0] ?? 'webm';
    const r = await transcribeAudio(
      { feature: 'meeting_audio', userId: a.principal.id, source: 'feature' },
      {
        audio: new Blob([bytes as BlobPart], { type: piece.mime }),
        filename: `potongan.${ext}`,
        language: RECORDING_LANGUAGE,
        prompt: await promptFor(a),
        timeoutMs: NOTE_AUDIO_TIMEOUT_MS,
      },
    );
    const kept = await liveRepo.setPieceDone(id, r.text);
    if ((await dropRaw(storageKey, sourceId)) && kept) await liveRepo.clearChunkKey(id);
  } catch (err) {
    const code = codeOf(err);
    logger.warn(
      { ...safeErrFields(err), sourceId, chunkId: id, code },
      'live piece not transcribed',
    );
    try {
      // The recording was deleted meanwhile: nothing will ever retry this piece.
      if (!(await liveRepo.setPieceFailed(id, code))) await dropRaw(storageKey, sourceId);
    } catch (dbErr) {
      logger.error({ ...safeErrFields(dbErr), sourceId, chunkId: id }, 'failed to mark live piece');
    }
  }
}

/** Starts the text of a stored piece in the background. */
export function startPiece(a: Access, piece: Piece, bytes: Uint8Array): void {
  const set = pieceJobs.get(piece.sourceId) ?? new Set<Promise<void>>();
  pieceJobs.set(piece.sourceId, set);
  const job = transcribePiece(a, piece, bytes).finally(() => {
    set.delete(job);
    if (set.size === 0) pieceJobs.delete(piece.sourceId);
  });
  set.add(job);
  track(job);
}

/** Pieces not yet turned into text (failed, or left by a restart) get one more try, in order. */
async function retryPieces(a: Access, sourceId: string, mime: string): Promise<void> {
  await Promise.allSettled([...(pieceJobs.get(sourceId) ?? [])]);
  const open = (await liveRepo.listChunks(sourceId)).filter(
    (c) => c.kind === 'piece' && c.status !== 'done' && c.storageKey,
  );
  for (const c of open) {
    const bytes = await readRaw(c.storageKey as string);
    if (bytes)
      await transcribePiece(
        a,
        { id: c.id, sourceId, storageKey: c.storageKey as string, mime },
        bytes,
      );
  }
}

type Joined = { storageKey: string; mime: string };

/**
 * Joins the unbroken run of parts from 0 into one object, part by part (only one part in memory),
 * checks the result's type, points the row at it and deletes every part object. Without parts to
 * join, the file of an earlier finish (if any) is used.
 */
async function joinParts(
  a: Access,
  sourceId: string,
  claim: Date,
  current: Joined | null,
): Promise<Joined | null> {
  const parts = (await liveRepo.listChunks(sourceId)).filter(
    (c) => c.kind === 'part' && c.storageKey,
  );
  const run = unbrokenRun(parts);
  const first = run[0] ? await readRaw(run[0].storageKey as string) : null;
  const ext: NoteAudioExt | null = first ? sniffAudio(first) : null;
  if (!first || !ext) return current;
  const key = audioKey(a.row.id, a.principal.id, ext);
  const mime = NOTE_AUDIO_TYPES[ext];
  const out = storage().file(key).writer({ type: mime, partSize: JOIN_PART_SIZE });
  let size = 0;
  try {
    for (const part of run) {
      const bytes = part === run[0] ? first : await readRaw(part.storageKey as string);
      if (!bytes) break; // a lost object ends the run like a missing upload
      await out.write(bytes); // flushed before the next part is read: one part in memory
      size += bytes.byteLength;
    }
    await out.end();
  } catch (err) {
    await dropRaw(key, sourceId);
    throw new Error(`Failed to join live recording ${sourceId}: ${(err as Error).message}`);
  }
  const head = await storage().file(key).slice(0, SNIFF_BYTES).bytes();
  if (sniffAudio(head) !== ext) {
    await dropRaw(key, sourceId);
    throw new Error(`Joined live recording ${sourceId} is not ${ext} audio`);
  }
  if (!(await liveRepo.setJoined(sourceId, claim, { storageKey: key, mime, byteSize: size }))) {
    await dropRaw(key, sourceId);
    throw new ClaimLost();
  }
  if (current) await dropRaw(current.storageKey, sourceId);
  for (const p of parts) {
    if (await dropRaw(p.storageKey as string, sourceId)) await liveRepo.clearChunkKey(p.id);
  }
  logger.info({ sourceId, parts: run.length, bytes: size }, 'live recording joined');
  return { storageKey: key, mime };
}

/**
 * The finish job of a `pending` live row: texts, file, then separation. Every piece failed but
 * separation worked → the transcript comes from the speakers; both failed → `failed`, file kept.
 * Its row writes hold only while `claim` still owns the row (a stale job cannot overwrite).
 */
async function finishLive(a: Access, sourceId: string, claim: Date): Promise<void> {
  const eventId = a.row.id;
  try {
    const row = await repo.getSource(eventId, sourceId, 'audio');
    if (!row) return;
    await retryPieces(a, sourceId, row.mime);
    const current = row.storageKey ? { storageKey: row.storageKey, mime: row.mime } : null;
    const file = await joinParts(a, sourceId, claim, current);
    const pieces = (await liveRepo.listChunks(sourceId)).filter((c) => c.kind === 'piece');
    const text = joinPieceTexts(
      pieces.map((p) => (p.status === 'done' ? (p.transcript ?? '') : '')),
    );
    const pieceCode = pieces.find((p) => p.errorCode)?.errorCode ?? RECORDING_ERRORS.failed;
    const startedAt = file && (await isSpeakerSeparationAvailable()) ? new Date() : null;
    if (!text && !startedAt) {
      if (!(await repo.setAudioFailed(sourceId, pieceCode, claim))) throw new ClaimLost();
      return;
    }
    const separate = async (at: Date) => {
      const bytes = file ? await readRaw(file.storageKey) : null;
      if (!file || !bytes) {
        throw new Error(`Joined live recording ${sourceId} vanished before separation`);
      }
      const job = { eventId, sourceId, userId: a.principal.id, startedAt: at };
      await runSpeakerSeparation(job, {
        bytes,
        mime: file.mime,
        language: RECORDING_LANGUAGE,
        durationSeconds: row.durationSeconds,
      });
    };
    if (!text && startedAt) {
      // No piece text: the row stays `pending` until the speakers give the transcript (or fail).
      if (!(await startSpeakersOnly(sourceId, claim, startedAt))) throw new ClaimLost();
      await separate(startedAt);
      const after = await repo.getSource(eventId, sourceId, 'audio');
      const said = after?.speakersStatus === 'done' ? (after.utterances ?? []) : [];
      await settleFromSpeakers(sourceId, startedAt, {
        said: said.map((u) => u.text.trim()).join(' '),
        durationSeconds: row.durationSeconds,
        language: RECORDING_LANGUAGE,
        failCode: pieceCode,
      });
      return;
    }
    const done = {
      transcript: text,
      durationSeconds: row.durationSeconds,
      language: RECORDING_LANGUAGE,
    };
    if (!(await repo.setAudioDone(sourceId, done, startedAt, claim))) throw new ClaimLost();
    logger.info(
      { eventId, sourceId, pieces: pieces.length, length: text.length },
      'live recording finished',
    );
    if (startedAt) await separate(startedAt);
  } catch (err) {
    if (err instanceof ClaimLost) {
      logger.warn({ eventId, sourceId }, 'live recording finish taken over, result dropped');
      return;
    }
    logger.error({ ...safeErrFields(err), eventId, sourceId }, 'live recording finish failed');
    try {
      await repo.setAudioFailed(sourceId, RECORDING_ERRORS.failed, claim);
    } catch (dbErr) {
      logger.error({ ...safeErrFields(dbErr), eventId, sourceId }, 'failed to mark live recording');
    }
  }
}

/** True while this process runs the finish job of the recording (a retry is refused then). */
export const isFinishing = (sourceId: string): boolean => finishing.has(sourceId);

/**
 * Starts the finish job in the background (finish, and a retry of a failed or stale live row) with
 * the claim its row writes are checked against; one job per recording in this process.
 */
export function startLiveFinish(a: Access, sourceId: string, claim: Date): void {
  if (finishing.has(sourceId)) {
    logger.warn({ eventId: a.row.id, sourceId }, 'live recording finish already running');
    return;
  }
  finishing.add(sourceId);
  track(
    finishLive(a, sourceId, claim)
      .then(() => announceTranscriptReady(a, sourceId))
      .finally(() => finishing.delete(sourceId)),
  );
}
