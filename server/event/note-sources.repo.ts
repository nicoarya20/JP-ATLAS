/** Queries on `event_note_source`: one event's photos and the rows the sweeper picks up. */
import { and, count, desc, eq, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { db } from '../db';
import { eventNoteSource, profile, user } from '../db/schema';
import type { EventNoteSourceStatus } from '../pm/enums';
import { displayNameSql } from '../profile/profile.name';
import type { NoteSourceRow } from './note-sources.dto';

const columns = {
  id: eventNoteSource.id,
  eventId: eventNoteSource.eventId,
  status: eventNoteSource.status,
  storageKey: eventNoteSource.storageKey,
  mime: eventNoteSource.mime,
  transcript: eventNoteSource.transcript,
  uploadedBy: eventNoteSource.uploadedBy,
  uploaderName: displayNameSql,
  createdAt: eventNoteSource.createdAt,
  updatedAt: eventNoteSource.updatedAt,
  deleteRawAfter: eventNoteSource.deleteRawAfter,
} as const;

const withUploader = () =>
  db
    .select(columns)
    .from(eventNoteSource)
    .leftJoin(user, eq(user.id, eventNoteSource.uploadedBy))
    .leftJoin(profile, eq(profile.userId, eventNoteSource.uploadedBy));

export async function countForEvent(eventId: string): Promise<number> {
  const [r] = await db
    .select({ n: count() })
    .from(eventNoteSource)
    .where(eq(eventNoteSource.eventId, eventId));
  return r?.n ?? 0;
}

export async function insertPhoto(v: {
  eventId: string;
  storageKey: string;
  mime: string;
  byteSize: number;
  uploadedBy: string;
  deleteRawAfter: Date;
}): Promise<string> {
  const [row] = await db
    .insert(eventNoteSource)
    .values({ ...v, kind: 'photo', status: 'pending' })
    .returning({ id: eventNoteSource.id });
  if (!row) throw new Error('Failed to insert meeting photo row');
  return row.id;
}

/** One source of one event (a source of another event answers undefined). */
export async function getSource(eventId: string, id: string): Promise<NoteSourceRow | undefined> {
  const [row] = await withUploader().where(
    and(eq(eventNoteSource.id, id), eq(eventNoteSource.eventId, eventId)),
  );
  return row;
}

export const listSources = (eventId: string): Promise<NoteSourceRow[]> =>
  withUploader()
    .where(eq(eventNoteSource.eventId, eventId))
    .orderBy(desc(eventNoteSource.createdAt), desc(eventNoteSource.id));

/**
 * Claims one photo for a new read: sets it `pending` unless another read holds it, i.e. it is
 * already `pending` and changed less than `stuckMs` ago (compared on the DB clock). False = lost.
 */
export async function claimForRead(eventId: string, id: string, stuckMs: number): Promise<boolean> {
  const rows = await db
    .update(eventNoteSource)
    .set({ status: 'pending', updatedAt: sql`now()` })
    .where(
      and(
        eq(eventNoteSource.id, id),
        eq(eventNoteSource.eventId, eventId),
        or(
          ne(eventNoteSource.status, 'pending'),
          sql`${eventNoteSource.updatedAt} < now() - ${stuckMs}::int * interval '1 millisecond'`,
        ),
      ),
    )
    .returning({ id: eventNoteSource.id });
  return rows.length === 1;
}

export async function setResult(
  id: string,
  status: EventNoteSourceStatus,
  transcript?: string,
): Promise<void> {
  await db
    .update(eventNoteSource)
    .set({ status, ...(transcript === undefined ? {} : { transcript }) })
    .where(eq(eventNoteSource.id, id));
}

export async function deleteSource(id: string): Promise<void> {
  await db.delete(eventNoteSource).where(eq(eventNoteSource.id, id));
}

export async function clearStorageKey(id: string): Promise<void> {
  await db.update(eventNoteSource).set({ storageKey: null }).where(eq(eventNoteSource.id, id));
}

type KeyRow = { id: string; storageKey: string | null };

/** Rows whose raw photo is past its retention, oldest first. */
export const expiredRaw = (now: Date, limit: number): Promise<KeyRow[]> =>
  db
    .select({ id: eventNoteSource.id, storageKey: eventNoteSource.storageKey })
    .from(eventNoteSource)
    .where(and(isNotNull(eventNoteSource.storageKey), lte(eventNoteSource.deleteRawAfter, now)))
    .orderBy(eventNoteSource.deleteRawAfter, eventNoteSource.id)
    .limit(limit);

/**
 * Rows left behind by a purged event (`event_id` SET NULL), by `delete_raw_after` so a row whose
 * object delete failed (and was postponed) goes behind the others.
 */
export const orphans = (limit: number): Promise<KeyRow[]> =>
  db
    .select({ id: eventNoteSource.id, storageKey: eventNoteSource.storageKey })
    .from(eventNoteSource)
    .where(isNull(eventNoteSource.eventId))
    .orderBy(eventNoteSource.deleteRawAfter, eventNoteSource.id)
    .limit(limit);

/** Moves a row whose object delete failed behind the queue until `until`, so it cannot block newer rows. */
export async function postponeSweep(id: string, until: Date): Promise<void> {
  await db
    .update(eventNoteSource)
    .set({ deleteRawAfter: until })
    .where(eq(eventNoteSource.id, id));
}
