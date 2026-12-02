/** Queries on `event_note_source`: one event's photos and recordings, claims and results. */
import { and, count, desc, eq, ne, or, sql } from 'drizzle-orm';
import { db } from '../db';
import { eventNoteSource, profile, user } from '../db/schema';
import type { EventNoteSourceKind, EventNoteSourceStatus } from '../pm/enums';
import { displayNameSql } from '../profile/profile.name';
import type { NoteSourceRow } from './note-sources.dto';

const columns = {
  id: eventNoteSource.id,
  eventId: eventNoteSource.eventId,
  kind: eventNoteSource.kind,
  status: eventNoteSource.status,
  storageKey: eventNoteSource.storageKey,
  mime: eventNoteSource.mime,
  byteSize: eventNoteSource.byteSize,
  durationSeconds: eventNoteSource.durationSeconds,
  language: eventNoteSource.language,
  errorCode: eventNoteSource.errorCode,
  origin: eventNoteSource.origin,
  speakersStatus: eventNoteSource.speakersStatus,
  speakersErrorCode: eventNoteSource.speakersErrorCode,
  speakersStartedAt: eventNoteSource.speakersStartedAt,
  utterances: eventNoteSource.utterances,
  speakerCount: eventNoteSource.speakerCount,
  speakerNames: eventNoteSource.speakerNames,
  transcript: eventNoteSource.transcript,
  uploadedBy: eventNoteSource.uploadedBy,
  uploaderName: displayNameSql,
  createdAt: eventNoteSource.createdAt,
  updatedAt: eventNoteSource.updatedAt,
  deleteRawAfter: eventNoteSource.deleteRawAfter,
} as const;

/**
 * A list leaves the utterances out (they can be large and only one recording's are ever shown);
 * `GET /:sid/speakers` loads them for one recording.
 */
const listColumns = { ...columns, utterances: sql<NoteSourceRow['utterances']>`null` };

const withUploader = (cols: typeof columns | typeof listColumns = columns) =>
  db
    .select(cols)
    .from(eventNoteSource)
    .leftJoin(user, eq(user.id, eventNoteSource.uploadedBy))
    .leftJoin(profile, eq(profile.userId, eventNoteSource.uploadedBy));

/** How many sources of `kind` the event holds (photos and recordings have separate limits). */
export async function countForEvent(eventId: string, kind: EventNoteSourceKind): Promise<number> {
  const [r] = await db
    .select({ n: count() })
    .from(eventNoteSource)
    .where(and(eq(eventNoteSource.eventId, eventId), eq(eventNoteSource.kind, kind)));
  return r?.n ?? 0;
}

type NewSource = {
  eventId: string;
  storageKey: string;
  mime: string;
  byteSize: number;
  uploadedBy: string;
  deleteRawAfter: Date;
};

export async function insertPhoto(v: NewSource): Promise<string> {
  const [row] = await db
    .insert(eventNoteSource)
    .values({ ...v, kind: 'photo', status: 'pending' })
    .returning({ id: eventNoteSource.id });
  if (!row) throw new Error('Failed to insert meeting photo row');
  return row.id;
}

/** A recording row, `pending` until transcribed; the DB refuses it without a consent time. */
export async function insertAudio(v: NewSource & { consentConfirmedAt: Date }): Promise<string> {
  const { consentConfirmedAt, ...rest } = v;
  const [row] = await db
    .insert(eventNoteSource)
    .values({
      ...rest,
      kind: 'audio',
      status: 'pending',
      consentConfirmedBy: v.uploadedBy,
      consentConfirmedAt,
    })
    .returning({ id: eventNoteSource.id });
  if (!row) throw new Error('Failed to insert meeting recording row');
  return row.id;
}

/** One source of one event (a source of another event answers undefined). */
export async function getSource(
  eventId: string,
  id: string,
  kind?: EventNoteSourceKind,
): Promise<NoteSourceRow | undefined> {
  const [row] = await withUploader().where(
    and(
      eq(eventNoteSource.id, id),
      eq(eventNoteSource.eventId, eventId),
      kind ? eq(eventNoteSource.kind, kind) : undefined,
    ),
  );
  return row;
}

export const listSources = (
  eventId: string,
  kind?: EventNoteSourceKind,
): Promise<NoteSourceRow[]> =>
  withUploader(listColumns)
    .where(
      and(eq(eventNoteSource.eventId, eventId), kind ? eq(eventNoteSource.kind, kind) : undefined),
    )
    .orderBy(desc(eventNoteSource.createdAt), desc(eventNoteSource.id));

/**
 * Claims one source for a new read: sets it `pending` unless another read holds it, i.e. it is
 * already `pending` and changed less than `stuckMs` ago (compared on the DB clock). Returns the
 * claim (the `updated_at` written, see `ownedBy`), or null when lost.
 */
export async function claimForRead(
  eventId: string,
  id: string,
  stuckMs: number,
): Promise<Date | null> {
  const claim = new Date();
  const rows = await db
    .update(eventNoteSource)
    .set({ status: 'pending', errorCode: null, updatedAt: claim })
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
  return rows.length === 1 ? claim : null;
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

/**
 * The row while a job claimed at `claim` still owns it: `pending` with the `updated_at` the claim
 * wrote (a JS `Date`, so it compares exactly). A retry that took a stale row over wrote a newer one.
 * Without `claim`, just the row.
 */
export const ownedBy = (id: string, claim?: Date) =>
  claim
    ? and(
        eq(eventNoteSource.id, id),
        eq(eventNoteSource.status, 'pending'),
        eq(eventNoteSource.updatedAt, claim),
      )
    : eq(eventNoteSource.id, id);

/** Marks a recording `failed` and stores why; with `claim`, only while that job owns it (false = lost). */
export async function setAudioFailed(
  id: string,
  errorCode: string,
  claim?: Date,
): Promise<boolean> {
  const rows = await db
    .update(eventNoteSource)
    .set({ status: 'failed', errorCode })
    .where(ownedBy(id, claim))
    .returning({ id: eventNoteSource.id });
  return rows.length === 1;
}

/**
 * Records a finished transcription: text, billed length and language. With `speakersStartedAt` the
 * row is `done` and its speaker separation `pending` in one write (so a client never inserts the
 * plain text while separation is about to start); null means no separation. Earlier speaker
 * results and names are cleared either way. With `claim`, only while that job owns the row.
 */
export async function setAudioDone(
  id: string,
  v: { transcript: string; durationSeconds: number | null; language: string },
  speakersStartedAt: Date | null = null,
  claim?: Date,
): Promise<boolean> {
  const rows = await db
    .update(eventNoteSource)
    .set({
      status: 'done',
      errorCode: null,
      ...v,
      speakersStatus: speakersStartedAt ? 'pending' : null,
      speakersStartedAt,
      speakersErrorCode: null,
      utterances: null,
      speakerCount: null,
      speakerNames: {},
    })
    .where(ownedBy(id, claim))
    .returning({ id: eventNoteSource.id });
  return rows.length === 1;
}

export async function deleteSource(id: string): Promise<void> {
  await db.delete(eventNoteSource).where(eq(eventNoteSource.id, id));
}

export async function clearStorageKey(id: string): Promise<void> {
  await db.update(eventNoteSource).set({ storageKey: null }).where(eq(eventNoteSource.id, id));
}
