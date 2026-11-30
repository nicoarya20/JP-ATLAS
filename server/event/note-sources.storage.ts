/** Raw meeting photos on object storage: type sniffing, keys and fail-soft object calls. */

import { MEETING_AI_TIMEOUT_MS } from '../ai/meeting.limits';
import { sniffImage } from '../api/app-avatar';
import { logger } from '../logger';
import { storage } from '../storage';

export const NOTE_PHOTO_MAX_BYTES = 3 * 1024 * 1024;
export const NOTE_PHOTO_MAX_PER_EVENT = 10;
export const NOTE_PHOTO_RETENTION_DAYS = 30;
/** A `pending` photo untouched this long is a read that died (twice the AI timeout); a retry may claim it. */
export const NOTE_PHOTO_STUCK_MS = 2 * MEETING_AI_TIMEOUT_MS;
const MS_PER_DAY = 86_400_000;

/** Only photo formats the reader accepts; GIF, SVG and HEIC are refused. */
export const NOTE_PHOTO_TYPES = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
} as const;
export type NotePhotoExt = keyof typeof NOTE_PHOTO_TYPES;
export type NotePhotoMime = (typeof NOTE_PHOTO_TYPES)[NotePhotoExt];

/** Type from the first bytes (the client's content-type is not trusted), or null when unsupported. */
export function sniffPhoto(bytes: Uint8Array): NotePhotoExt | null {
  const ext = sniffImage(bytes);
  return ext === 'gif' || ext === null ? null : ext;
}

/** `events/<eventId>/<userId>/<random>.<ext>`: never derived from the uploaded file name. */
export const photoKey = (eventId: string, userId: string, ext: NotePhotoExt) =>
  `events/${eventId}/${userId}/${crypto.randomUUID()}.${ext}`;

/** When the raw photo is due for deletion if uploaded at `now`. */
export const deleteRawAfterFor = (now: Date) =>
  new Date(now.getTime() + NOTE_PHOTO_RETENTION_DAYS * MS_PER_DAY);

export async function writePhoto(key: string, bytes: Uint8Array, mime: NotePhotoMime) {
  await storage().write(key, bytes, { type: mime });
}

/** The stored bytes, or null when the object is gone. */
export async function readPhoto(key: string): Promise<Uint8Array | null> {
  const obj = storage().file(key);
  if (!(await obj.exists())) return null;
  return obj.bytes();
}

/** Streams the object, or null when it is gone. */
export async function openPhoto(key: string): Promise<ReadableStream | null> {
  const obj = storage().file(key);
  return (await obj.exists()) ? obj.stream() : null;
}

/** Deletes the object; a failure is logged (ids only) and reported as false, never thrown. */
export async function dropPhoto(key: string, sourceId?: string): Promise<boolean> {
  try {
    await storage().file(key).delete();
    return true;
  } catch (err) {
    logger.warn({ err, sourceId }, 'failed to delete meeting photo object');
    return false;
  }
}
