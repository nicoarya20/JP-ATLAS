/**
 * Photos of the minutes (05-events #16): store the raw photo, read it into text, keep or drop it.
 * The text is only returned: the client puts it in the editor and saves through `PUT /note`, so the
 * optimistic lock stays the single write path of the minutes. Logs carry ids, sizes and status,
 * never the transcript or the file name.
 */
import { eq } from 'drizzle-orm';
import { canManageEvent, canViewEvent, canWriteNote } from '../access/event.policy';
import type { Principal } from '../access/types';
import { AiQuotaError } from '../ai/ai.quota';
import { aiAvailable } from '../ai/ai.resolve';
import { aiFailureResponse, aiQuotaResponse, aiRateLimitedResponse } from '../ai/ai.respond';
import { checkMeetingAiRate, transcribePhoto } from '../ai/meeting-photo.service';
import { db } from '../db';
import { eventNote } from '../db/schema';
import { logger } from '../logger';
import { PM_ERRORS, type PmCode } from '../pm/errors';
import { storageEnabled } from '../storage';
import type { EventRow } from './events.dto';
import { loadParticipantSummaries } from './events.participants';
import { loadEventRow, membershipFor, subjectOf } from './events.sql';
import { refuse } from './events.validate';
import { type NoteSourceView, toView } from './note-sources.dto';
import * as repo from './note-sources.repo';
import {
  deleteRawAfterFor,
  dropPhoto,
  NOTE_PHOTO_MAX_BYTES,
  NOTE_PHOTO_MAX_PER_EVENT,
  NOTE_PHOTO_STUCK_MS,
  NOTE_PHOTO_TYPES,
  openPhoto,
  photoKey,
  readPhoto,
  sniffPhoto,
  writePhoto,
} from './note-sources.storage';

export type Failure = {
  ok: false;
  http: number;
  body: { error: string; code: string; [extra: string]: unknown };
  headers?: Record<string, string>;
};
export type Result<T> = { ok: true; value: T } | Failure;

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const pmFail = (code: PmCode, error?: string): Failure => {
  const { http, message } = PM_ERRORS[code];
  return { ok: false, http, body: { error: http < 500 && error ? error : message, code } };
};
const raw = (http: number, code: string, error: string): Failure => ({
  ok: false,
  http,
  body: { error, code },
});

const MESSAGES = {
  canceled: 'Acara ini sudah dibatalkan, jadi foto notulensi tidak bisa ditambah lagi.',
  final: 'Notulensi ini sudah ditandai final, jadi foto tidak bisa ditambah lagi.',
  fileRequired: 'Pilih foto notulensi untuk diunggah.',
  tooLarge: 'Ukuran foto maksimal 3 MB. Kecilkan foto atau potret lebih dekat, lalu coba lagi.',
  badType: 'Format foto harus JPEG, PNG, atau WEBP.',
  pending: 'Foto ini masih dibaca. Tunggu sebentar, lalu coba lagi.',
} as const;

type Access = {
  row: EventRow;
  principal: Principal;
  isGuest: boolean;
  membership: Awaited<ReturnType<typeof membershipFor>>;
};

async function loadAccess(p: Principal, eventId: string): Promise<Access | null> {
  const row = await loadEventRow(eventId);
  if (!row) return null;
  const [guests, membership] = await Promise.all([
    loadParticipantSummaries(p.id, [eventId], db),
    membershipFor(p, row.projectId, db),
  ]);
  return { row, principal: p, isGuest: guests.get(eventId)?.isParticipant ?? false, membership };
}

const subject = (a: Access) => subjectOf(a.row, a.isGuest);

/** Event + policy for reading photos; a hidden event answers the same 404 as a missing one. */
async function forView(p: Principal, eventId: string): Promise<Result<Access>> {
  const a = await loadAccess(p, eventId);
  if (!a) return pmFail('NOT_FOUND');
  const d = canViewEvent(p, subject(a), a.membership);
  return d.ok ? ok(a) : pmFail(refuse(d.code).code);
}

/** Event + policy for adding or re-reading photos: writer, live event, minutes not final. */
async function forWrite(p: Principal, eventId: string): Promise<Result<Access>> {
  const a = await loadAccess(p, eventId);
  if (!a) return pmFail('NOT_FOUND');
  const d = canWriteNote(p, subject(a), a.membership);
  if (!d.ok) return pmFail(refuse(d.code).code);
  if (a.row.canceledAt) return pmFail('EVENT_CANCELED', MESSAGES.canceled);
  const [note] = await db
    .select({ status: eventNote.status })
    .from(eventNote)
    .where(eq(eventNote.eventId, eventId));
  if (note?.status === 'confirmed') return pmFail('WRONG_STATE', MESSAGES.final);
  return ok(a);
}

/** Storage and AI switched on; checked before anything is validated, stored or sent. */
async function gateServices(): Promise<Failure | null> {
  if (!storageEnabled()) return pmFail('STORAGE_DISABLED');
  if (await aiAvailable('meeting_photo')) return null;
  const r = aiFailureResponse('disabled');
  return { ok: false, http: r.http, body: r.body };
}

/** The per-user AI limit; checked last, so a refused file never spends the caller's quota. */
function gateRate(userId: string): Failure | null {
  const rate = checkMeetingAiRate(userId);
  if (!rate.limited) return null;
  const r = aiRateLimitedResponse(rate.retryAfterSeconds);
  return { ok: false, http: r.http, body: r.body, headers: r.headers };
}

/** Whether a `pending` row is a read still running (not one that died with its process). */
const readingNow = (src: { status: string; updatedAt: Date }, now: number) =>
  src.status === 'pending' && now - src.updatedAt.getTime() < NOTE_PHOTO_STUCK_MS;

export type PhotoOutcome = { source: NoteSourceView; text: string };

/** Reads the photo and records the outcome; a failed read keeps the photo and reports the AI error. */
async function transcribeStored(
  a: Access,
  sourceId: string,
  bytes: Uint8Array,
  mime: string,
): Promise<Result<PhotoOutcome>> {
  const eventId = a.row.id;
  let r: Awaited<ReturnType<typeof transcribePhoto>>;
  try {
    r = await transcribePhoto(
      {
        bytes,
        mime: mime as (typeof NOTE_PHOTO_TYPES)[keyof typeof NOTE_PHOTO_TYPES],
        eventTitle: a.row.title,
      },
      { userId: a.principal.id, eventId },
    );
  } catch (err) {
    await repo.setResult(sourceId, 'failed');
    if (err instanceof AiQuotaError) {
      const q = aiQuotaResponse(err);
      const row = await repo.getSource(eventId, sourceId);
      return {
        ok: false,
        http: q.http,
        body: { ...q.body, ...(row ? { source: toView(row, eventId) } : {}) },
      };
    }
    throw new Error(`Failed to read meeting photo ${sourceId}: ${(err as Error).message}`);
  }
  const current = async () => {
    const row = await repo.getSource(eventId, sourceId);
    if (!row) throw new Error(`Meeting photo ${sourceId} vanished while being read`);
    return toView(row, eventId);
  };
  if (!r.ok) {
    await repo.setResult(sourceId, 'failed');
    const f = aiFailureResponse(r.reason);
    logger.info({ eventId, sourceId, reason: r.reason }, 'meeting photo kept after failed read');
    return { ok: false, http: f.http, body: { ...f.body, source: await current() } };
  }
  await repo.setResult(sourceId, 'done', r.text);
  logger.info({ eventId, sourceId, length: r.text.length }, 'meeting photo read');
  return ok({ source: await current(), text: r.text });
}

/** Upload: validate, store the raw photo, then read it. */
export async function uploadPhoto(
  p: Principal,
  eventId: string,
  file: unknown,
): Promise<Result<PhotoOutcome>> {
  const access = await forWrite(p, eventId);
  if (!access.ok) return access;
  const off = await gateServices();
  if (off) return off;
  if (!(file instanceof Blob) || file.size === 0)
    return raw(400, 'FILE_REQUIRED', MESSAGES.fileRequired);
  if (file.size > NOTE_PHOTO_MAX_BYTES) return raw(413, 'FILE_TOO_LARGE', MESSAGES.tooLarge);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = sniffPhoto(bytes);
  if (!ext) return raw(415, 'UNSUPPORTED_TYPE', MESSAGES.badType);
  if ((await repo.countForEvent(eventId)) >= NOTE_PHOTO_MAX_PER_EVENT) return pmFail('PHOTO_LIMIT');
  const limited = gateRate(p.id);
  if (limited) return limited;

  const key = photoKey(eventId, p.id, ext);
  const mime = NOTE_PHOTO_TYPES[ext];
  await writePhoto(key, bytes, mime);
  let sourceId: string;
  try {
    sourceId = await repo.insertPhoto({
      eventId,
      storageKey: key,
      mime,
      byteSize: bytes.byteLength,
      uploadedBy: p.id,
      deleteRawAfter: deleteRawAfterFor(new Date()),
    });
  } catch (err) {
    await dropPhoto(key);
    throw new Error(
      `Failed to record meeting photo for event ${eventId}: ${(err as Error).message}`,
    );
  }
  logger.info({ eventId, sourceId, bytes: bytes.byteLength, mime }, 'meeting photo stored');
  return transcribeStored(access.value, sourceId, bytes, mime);
}

/**
 * Retry: read the stored raw photo again. A `pending` row is refused while its read may still be
 * running; past `NOTE_PHOTO_STUCK_MS` it is a read that died, and the retry may take it over. The
 * row is claimed with a conditional update, so of two racing retries only one calls the AI.
 */
export async function retryPhoto(
  p: Principal,
  eventId: string,
  sourceId: string,
): Promise<Result<PhotoOutcome>> {
  const access = await forWrite(p, eventId);
  if (!access.ok) return access;
  const src = await repo.getSource(eventId, sourceId);
  if (!src) return pmFail('NOT_FOUND');
  if (!src.storageKey) return pmFail('RAW_DELETED');
  if (readingNow(src, Date.now())) return pmFail('WRONG_STATE', MESSAGES.pending);
  const off = await gateServices();
  if (off) return off;
  const limited = gateRate(p.id);
  if (limited) return limited;
  if (!(await repo.claimForRead(eventId, sourceId, NOTE_PHOTO_STUCK_MS))) {
    return pmFail('WRONG_STATE', MESSAGES.pending);
  }
  const bytes = await readPhoto(src.storageKey);
  if (!bytes) {
    await repo.setResult(sourceId, 'failed');
    return pmFail('RAW_DELETED');
  }
  return transcribeStored(access.value, sourceId, bytes, src.mime);
}

export async function listPhotos(
  p: Principal,
  eventId: string,
): Promise<Result<{ items: NoteSourceView[] }>> {
  const access = await forView(p, eventId);
  if (!access.ok) return access;
  const rows = await repo.listSources(eventId);
  return ok({ items: rows.map((r) => toView(r, eventId)) });
}

/** The stream and stored mime of the raw photo. */
export async function photoImage(
  p: Principal,
  eventId: string,
  sourceId: string,
): Promise<Result<{ stream: ReadableStream; mime: string }>> {
  const access = await forView(p, eventId);
  if (!access.ok) return access;
  const src = await repo.getSource(eventId, sourceId);
  if (!src) return pmFail('NOT_FOUND');
  if (!src.storageKey) return pmFail('RAW_DELETED');
  if (!storageEnabled()) return pmFail('STORAGE_DISABLED');
  const stream = await openPhoto(src.storageKey);
  return stream ? ok({ stream, mime: src.mime }) : pmFail('RAW_DELETED');
}

/** Delete by the uploader or a manager of the event: object first (fail-soft), then the row. */
export async function removePhoto(
  p: Principal,
  eventId: string,
  sourceId: string,
): Promise<Result<null>> {
  const access = await forView(p, eventId);
  if (!access.ok) return access;
  const src = await repo.getSource(eventId, sourceId);
  if (!src) return pmFail('NOT_FOUND');
  if (src.uploadedBy !== p.id) {
    const d = canManageEvent(p, subject(access.value), access.value.membership);
    if (!d.ok) return pmFail(refuse(d.code).code);
  }
  if (src.storageKey && storageEnabled()) await dropPhoto(src.storageKey, sourceId);
  await repo.deleteSource(sourceId);
  logger.info({ eventId, sourceId, actorId: p.id }, 'meeting photo deleted');
  return ok(null);
}
