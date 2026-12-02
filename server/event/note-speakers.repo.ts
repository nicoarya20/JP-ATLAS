/**
 * Speaker-separation writes on `event_note_source`. Each result is written only while the row is
 * still `pending` with the same `speakers_started_at` it was started with, so a job that was taken
 * over (stale) or whose row was re-transcribed cannot overwrite the newer state.
 */
import { and, eq, isNull, lt, ne, or } from 'drizzle-orm';
import { db } from '../db';
import { eventNoteSource } from '../db/schema';
import type { SpeakerUtterance } from './note-speakers.format';

const ownedBy = (id: string, startedAt: Date) =>
  and(
    eq(eventNoteSource.id, id),
    eq(eventNoteSource.speakersStatus, 'pending'),
    eq(eventNoteSource.speakersStartedAt, startedAt),
  );

/** Stores the separated utterances; false when the job no longer owns the row. */
export async function setSpeakersDone(
  id: string,
  startedAt: Date,
  v: { utterances: SpeakerUtterance[]; speakerCount: number },
): Promise<boolean> {
  const rows = await db
    .update(eventNoteSource)
    .set({ speakersStatus: 'done', speakersErrorCode: null, ...v })
    .where(ownedBy(id, startedAt))
    .returning({ id: eventNoteSource.id });
  return rows.length === 1;
}

/** Marks the separation failed with its reason; the plain transcript stays. */
export async function setSpeakersFailed(
  id: string,
  startedAt: Date,
  errorCode: string,
): Promise<boolean> {
  const rows = await db
    .update(eventNoteSource)
    .set({ speakersStatus: 'failed', speakersErrorCode: errorCode })
    .where(ownedBy(id, startedAt))
    .returning({ id: eventNoteSource.id });
  return rows.length === 1;
}

/**
 * Claims a transcribed (`done`) recording for a new separation: sets `pending` and a fresh start
 * time unless one is running (pending and started less than `stuckMs` ago). Returns the start time
 * the job must write back with, or null when another job holds the row or it is not transcribed.
 */
export async function claimSpeakers(
  eventId: string,
  id: string,
  stuckMs: number,
): Promise<Date | null> {
  const startedAt = new Date();
  const rows = await db
    .update(eventNoteSource)
    .set({
      speakersStatus: 'pending',
      speakersStartedAt: startedAt,
      speakersErrorCode: null,
      utterances: null,
      speakerCount: null,
      speakerNames: {},
    })
    .where(
      and(
        eq(eventNoteSource.id, id),
        eq(eventNoteSource.eventId, eventId),
        eq(eventNoteSource.status, 'done'),
        or(
          isNull(eventNoteSource.speakersStatus),
          ne(eventNoteSource.speakersStatus, 'pending'),
          lt(eventNoteSource.speakersStartedAt, new Date(startedAt.getTime() - stuckMs)),
        ),
      ),
    )
    .returning({ id: eventNoteSource.id });
  return rows.length === 1 ? startedAt : null;
}

/** Replaces the speaker names of a separated (`done`) recording; false when it is not `done`. */
export async function setSpeakerNames(
  eventId: string,
  id: string,
  names: Record<string, string>,
): Promise<boolean> {
  const rows = await db
    .update(eventNoteSource)
    .set({ speakerNames: names })
    .where(
      and(
        eq(eventNoteSource.id, id),
        eq(eventNoteSource.eventId, eventId),
        eq(eventNoteSource.speakersStatus, 'done'),
      ),
    )
    .returning({ id: eventNoteSource.id });
  return rows.length === 1;
}

/**
 * A live recording without any piece text: its speaker separation starts while the row stays
 * `pending` (the transcript can only come from the speakers). Only while the finish job claimed at
 * `claim` owns the row; `updated_at` keeps the claim.
 */
export async function startSpeakersOnly(
  id: string,
  claim: Date,
  startedAt: Date,
): Promise<boolean> {
  const rows = await db
    .update(eventNoteSource)
    .set({
      speakersStatus: 'pending',
      speakersStartedAt: startedAt,
      speakersErrorCode: null,
      utterances: null,
      speakerCount: null,
      speakerNames: {},
      updatedAt: claim,
    })
    .where(
      and(
        eq(eventNoteSource.id, id),
        eq(eventNoteSource.status, 'pending'),
        eq(eventNoteSource.updatedAt, claim),
      ),
    )
    .returning({ id: eventNoteSource.id });
  return rows.length === 1;
}

/**
 * Settles a `startSpeakersOnly` row in one write: `done` with the speakers' words as transcript, or
 * `failed` with `failCode` when no words came back. Only while that separation still owns the row.
 */
export async function settleFromSpeakers(
  id: string,
  startedAt: Date,
  v: { said: string; durationSeconds: number | null; language: string; failCode: string },
): Promise<boolean> {
  const done = v.said.length > 0;
  const rows = await db
    .update(eventNoteSource)
    .set({
      status: done ? 'done' : 'failed',
      errorCode: done ? null : v.failCode,
      transcript: done ? v.said : null,
      durationSeconds: v.durationSeconds,
      language: v.language,
    })
    .where(
      and(
        eq(eventNoteSource.id, id),
        eq(eventNoteSource.status, 'pending'),
        eq(eventNoteSource.speakersStartedAt, startedAt),
      ),
    )
    .returning({ id: eventNoteSource.id });
  return rows.length === 1;
}
