/**
 * Sweep queries on `event_note_source`: rows past their raw retention, orphans of a purged event,
 * and rows whose object delete failed (postponed, or detached on delete so the sweep finishes it).
 */
import { and, eq, isNotNull, isNull, lte } from 'drizzle-orm';
import { db } from '../db';
import { eventNoteSource } from '../db/schema';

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
  await db.update(eventNoteSource).set({ deleteRawAfter: until }).where(eq(eventNoteSource.id, id));
}

/**
 * A recording the user deleted whose objects could not all be deleted: it leaves the event (an
 * orphan, see `orphans`) and the sweep deletes the objects first, then the row.
 */
export async function detachForSweep(id: string): Promise<void> {
  await db
    .update(eventNoteSource)
    .set({ eventId: null, deleteRawAfter: new Date() })
    .where(eq(eventNoteSource.id, id));
}
