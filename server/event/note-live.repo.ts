/**
 * Queries of a live meeting recording: its `event_note_source` row (origin `live`) and the chunks
 * in `event_note_live_chunk`. One chunk per (source, kind, seq): a resent chunk finds the stored one.
 */
import { and, asc, eq, isNotNull, isNull, lte, or, sum } from 'drizzle-orm';
import { db } from '../db';
import { eventNoteLiveChunk, eventNoteSource } from '../db/schema';
import type { EventNoteLiveChunkKind, EventNoteLiveChunkStatus } from '../pm/enums';
import { ownedBy } from './note-sources.repo';

export type LiveChunkRow = {
  id: string;
  kind: EventNoteLiveChunkKind;
  seq: number;
  storageKey: string | null;
  byteSize: number;
  startMs: number | null;
  status: EventNoteLiveChunkStatus;
  transcript: string | null;
  errorCode: string | null;
};

/** A live row, `recording` until finished; no file yet (the parts are joined at the end). */
export async function insertLive(v: {
  eventId: string;
  mime: string;
  uploadedBy: string;
  deleteRawAfter: Date;
  consentConfirmedAt: Date;
}): Promise<string> {
  const [row] = await db
    .insert(eventNoteSource)
    .values({
      ...v,
      kind: 'audio',
      origin: 'live',
      status: 'recording',
      storageKey: null,
      byteSize: 0,
      consentConfirmedBy: v.uploadedBy,
    })
    .returning({ id: eventNoteSource.id });
  if (!row) throw new Error(`Failed to insert live recording row for event ${v.eventId}`);
  return row.id;
}

/** The caller's open (`recording`) live session of this event, if any. */
export async function openLiveFor(eventId: string, userId: string): Promise<string | undefined> {
  const [row] = await db
    .select({ id: eventNoteSource.id })
    .from(eventNoteSource)
    .where(
      and(
        eq(eventNoteSource.eventId, eventId),
        eq(eventNoteSource.uploadedBy, userId),
        eq(eventNoteSource.origin, 'live'),
        eq(eventNoteSource.status, 'recording'),
      ),
    )
    .orderBy(asc(eventNoteSource.createdAt))
    .limit(1);
  return row?.id;
}

/**
 * Stores a chunk; null when the same (source, kind, seq) is already there. A new chunk of a row
 * still `recording` refreshes its `updated_at`: the last-activity time the client reads to tell an
 * interrupted session (a finished row keeps its claim, see `ownedBy`).
 */
export async function insertChunk(v: {
  sourceId: string;
  kind: EventNoteLiveChunkKind;
  seq: number;
  storageKey: string;
  byteSize: number;
  startMs: number | null;
  status: EventNoteLiveChunkStatus;
}): Promise<string | null> {
  const [row] = await db
    .insert(eventNoteLiveChunk)
    .values(v)
    .onConflictDoNothing()
    .returning({ id: eventNoteLiveChunk.id });
  if (!row) return null;
  await db
    .update(eventNoteSource)
    .set({ updatedAt: new Date() })
    .where(and(eq(eventNoteSource.id, v.sourceId), eq(eventNoteSource.status, 'recording')));
  return row.id;
}

export async function chunkExists(
  sourceId: string,
  kind: EventNoteLiveChunkKind,
  seq: number,
): Promise<boolean> {
  const [row] = await db
    .select({ id: eventNoteLiveChunk.id })
    .from(eventNoteLiveChunk)
    .where(
      and(
        eq(eventNoteLiveChunk.sourceId, sourceId),
        eq(eventNoteLiveChunk.kind, kind),
        eq(eventNoteLiveChunk.seq, seq),
      ),
    );
  return row !== undefined;
}

/** Bytes of all parts stored so far for one recording. */
export async function partBytes(sourceId: string): Promise<number> {
  const [r] = await db
    .select({ n: sum(eventNoteLiveChunk.byteSize) })
    .from(eventNoteLiveChunk)
    .where(and(eq(eventNoteLiveChunk.sourceId, sourceId), eq(eventNoteLiveChunk.kind, 'part')));
  return Number(r?.n ?? 0);
}

/** Every chunk of one recording, pieces then parts, each in seq order. */
export const listChunks = (sourceId: string): Promise<LiveChunkRow[]> =>
  db
    .select({
      id: eventNoteLiveChunk.id,
      kind: eventNoteLiveChunk.kind,
      seq: eventNoteLiveChunk.seq,
      storageKey: eventNoteLiveChunk.storageKey,
      byteSize: eventNoteLiveChunk.byteSize,
      startMs: eventNoteLiveChunk.startMs,
      status: eventNoteLiveChunk.status,
      transcript: eventNoteLiveChunk.transcript,
      errorCode: eventNoteLiveChunk.errorCode,
    })
    .from(eventNoteLiveChunk)
    .where(eq(eventNoteLiveChunk.sourceId, sourceId))
    .orderBy(asc(eventNoteLiveChunk.kind), asc(eventNoteLiveChunk.seq));

/** Stores a piece's text; false when the chunk is gone (its recording was deleted). */
export async function setPieceDone(id: string, transcript: string): Promise<boolean> {
  const rows = await db
    .update(eventNoteLiveChunk)
    .set({ status: 'done', transcript, errorCode: null })
    .where(eq(eventNoteLiveChunk.id, id))
    .returning({ id: eventNoteLiveChunk.id });
  return rows.length === 1;
}

/** Marks a piece failed with its reason; false when the chunk is gone. */
export async function setPieceFailed(id: string, errorCode: string): Promise<boolean> {
  const rows = await db
    .update(eventNoteLiveChunk)
    .set({ status: 'failed', errorCode })
    .where(eq(eventNoteLiveChunk.id, id))
    .returning({ id: eventNoteLiveChunk.id });
  return rows.length === 1;
}

/** The chunk's object was deleted. */
export async function clearChunkKey(id: string): Promise<void> {
  await db
    .update(eventNoteLiveChunk)
    .set({ storageKey: null })
    .where(eq(eventNoteLiveChunk.id, id));
}

/**
 * Leaves `recording` for `pending` (finish): only the uploader's own open row, once. The 30-day
 * retention of the file counts from here. Returns the claim the finish job writes with, or null.
 */
export async function claimFinish(
  id: string,
  userId: string,
  v: { durationSeconds: number; deleteRawAfter: Date },
): Promise<Date | null> {
  const claim = new Date();
  const rows = await db
    .update(eventNoteSource)
    .set({ status: 'pending', errorCode: null, updatedAt: claim, ...v })
    .where(
      and(
        eq(eventNoteSource.id, id),
        eq(eventNoteSource.uploadedBy, userId),
        eq(eventNoteSource.status, 'recording'),
      ),
    )
    .returning({ id: eventNoteSource.id });
  return rows.length === 1 ? claim : null;
}

/** Points the row at the joined, playable file while the job claimed at `claim` owns it. */
export async function setJoined(
  id: string,
  claim: Date,
  v: { storageKey: string; mime: string; byteSize: number },
): Promise<boolean> {
  const rows = await db
    .update(eventNoteSource)
    .set({ ...v, updatedAt: claim })
    .where(ownedBy(id, claim))
    .returning({ id: eventNoteSource.id });
  return rows.length === 1;
}

/** Replaces the transcript (built from the speakers when every piece failed). */
export async function setTranscript(id: string, transcript: string): Promise<void> {
  await db.update(eventNoteSource).set({ transcript }).where(eq(eventNoteSource.id, id));
}

/** Chunks of one recording whose object still exists. */
export const chunkKeys = (sourceId: string): Promise<Array<{ id: string; storageKey: string }>> =>
  db
    .select({ id: eventNoteLiveChunk.id, storageKey: eventNoteLiveChunk.storageKey })
    .from(eventNoteLiveChunk)
    .where(and(eq(eventNoteLiveChunk.sourceId, sourceId), isNotNull(eventNoteLiveChunk.storageKey)))
    .orderBy(asc(eventNoteLiveChunk.id)) as Promise<Array<{ id: string; storageKey: string }>>;

/**
 * Chunk objects the sweeper deletes: of recordings past their retention or left by a purged event
 * (an abandoned session never joined its parts, so its row has no file of its own).
 */
export const sweepableChunks = (
  now: Date,
  limit: number,
): Promise<Array<{ id: string; sourceId: string; storageKey: string }>> =>
  db
    .select({
      id: eventNoteLiveChunk.id,
      sourceId: eventNoteLiveChunk.sourceId,
      storageKey: eventNoteLiveChunk.storageKey,
    })
    .from(eventNoteLiveChunk)
    .innerJoin(eventNoteSource, eq(eventNoteSource.id, eventNoteLiveChunk.sourceId))
    .where(
      and(
        isNotNull(eventNoteLiveChunk.storageKey),
        or(lte(eventNoteSource.deleteRawAfter, now), isNull(eventNoteSource.eventId)),
      ),
    )
    .orderBy(asc(eventNoteSource.deleteRawAfter), asc(eventNoteLiveChunk.id))
    .limit(limit) as Promise<Array<{ id: string; sourceId: string; storageKey: string }>>;
