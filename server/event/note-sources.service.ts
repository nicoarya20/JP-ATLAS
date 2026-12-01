/**
 * Photos of the minutes (05-events #16): store the raw photo, read it into text, keep or drop it.
 * The text is only returned: the client puts it in the editor and saves through `PUT /note`, so the
 * optimistic lock stays the single write path of the minutes. Logs carry ids, sizes and status,
 * never the transcript or the file name.
 */
import { canManageEvent } from '../access/event.policy';
import type { Principal } from '../access/types';
import { AiQuotaError } from '../ai/ai.quota';
import { aiAvailable } from '../ai/ai.resolve';
import { aiFailureResponse, aiQuotaResponse } from '../ai/ai.respond';
import { transcribePhoto } from '../ai/meeting-photo.service';
import { logger } from '../logger';
import { storageEnabled } from '../storage';
import { refuse } from './events.validate';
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
import { type NoteSourceView, toView } from './note-sources.dto';
import * as repo from './note-sources.repo';
import {
  deleteRawAfterFor,
  dropRaw,
  NOTE_PHOTO_MAX_BYTES,
  NOTE_PHOTO_MAX_PER_EVENT,
  NOTE_PHOTO_STUCK_MS,
  NOTE_PHOTO_TYPES,
  openPhoto,
  photoKey,
  readRaw,
  sniffPhoto,
  writeRaw,
} from './note-sources.storage';

export type { Failure, Result } from './note-sources.access';

const MESSAGES = {
  fileRequired: 'Pilih foto notulensi untuk diunggah.',
  tooLarge: 'Ukuran foto maksimal 3 MB. Kecilkan foto atau potret lebih dekat, lalu coba lagi.',
  badType: 'Format foto harus JPEG, PNG, atau WEBP.',
  pending: 'Foto ini masih dibaca. Tunggu sebentar, lalu coba lagi.',
} as const;

/** Storage and AI switched on; checked before anything is validated, stored or sent. */
async function gateServices(): Promise<Failure | null> {
  if (!storageEnabled()) return pmFail('STORAGE_DISABLED');
  if (await aiAvailable('meeting_photo')) return null;
  const r = aiFailureResponse('disabled');
  return { ok: false, http: r.http, body: r.body };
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
      const row = await repo.getSource(eventId, sourceId, 'photo');
      return {
        ok: false,
        http: q.http,
        body: { ...q.body, ...(row ? { source: toView(row, eventId) } : {}) },
      };
    }
    throw new Error(`Failed to read meeting photo ${sourceId}: ${(err as Error).message}`);
  }
  const current = async () => {
    const row = await repo.getSource(eventId, sourceId, 'photo');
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
  const access = await forWrite(p, eventId, 'foto');
  if (!access.ok) return access;
  const off = await gateServices();
  if (off) return off;
  if (!(file instanceof Blob) || file.size === 0)
    return raw(400, 'FILE_REQUIRED', MESSAGES.fileRequired);
  if (file.size > NOTE_PHOTO_MAX_BYTES) return raw(413, 'FILE_TOO_LARGE', MESSAGES.tooLarge);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = sniffPhoto(bytes);
  if (!ext) return raw(415, 'UNSUPPORTED_TYPE', MESSAGES.badType);
  if ((await repo.countForEvent(eventId, 'photo')) >= NOTE_PHOTO_MAX_PER_EVENT)
    return pmFail('PHOTO_LIMIT');
  const limited = gateRate(p.id);
  if (limited) return limited;

  const key = photoKey(eventId, p.id, ext);
  const mime = NOTE_PHOTO_TYPES[ext];
  await writeRaw(key, bytes, mime);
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
    await dropRaw(key);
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
  const access = await forWrite(p, eventId, 'foto');
  if (!access.ok) return access;
  const src = await repo.getSource(eventId, sourceId, 'photo');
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
  const bytes = await readRaw(src.storageKey);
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
  const rows = await repo.listSources(eventId, 'photo');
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
  const src = await repo.getSource(eventId, sourceId, 'photo');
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
  const src = await repo.getSource(eventId, sourceId, 'photo');
  if (!src) return pmFail('NOT_FOUND');
  if (src.uploadedBy !== p.id) {
    const d = canManageEvent(p, subject(access.value), access.value.membership);
    if (!d.ok) return pmFail(refuse(d.code).code);
  }
  if (src.storageKey && storageEnabled()) await dropRaw(src.storageKey, sourceId);
  await repo.deleteSource(sourceId);
  logger.info({ eventId, sourceId, actorId: p.id }, 'meeting photo deleted');
  return ok(null);
}
