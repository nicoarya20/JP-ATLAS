/**
 * Meeting outcome tables (event_outcome, event_note_source), migration 0031 (05-events #8 #9 #18).
 * The AI sorts the minutes into proposals; a human confirms, edits or discards each one, and only a
 * confirmed `task` outcome ever points at a task row. Enum columns are `text` + CHECK, tuples in
 * `server/pm/enums.ts`; timestamps are timestamptz like every new PM table.
 */
import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { SpeakerUtterance } from '../ai/adapters/assemblyai.adapter';
import {
  EVENT_NOTE_SOURCE_KINDS,
  EVENT_NOTE_SOURCE_ORIGINS,
  EVENT_NOTE_SOURCE_STATUSES,
  EVENT_NOTE_SPEAKERS_STATUSES,
  EVENT_OUTCOME_KINDS,
  EVENT_OUTCOME_STATUSES,
} from '../pm/enums';
import { user } from './schema.auth';
import { createdAt, oneOf, pk, updatedAt } from './schema.columns';
import { event } from './schema.events';
import { task } from './schema.task';

const tz = (name: string) => timestamp(name, { withTimezone: true });

/** One proposal sorted out of the minutes: a task, a decision, a piece of information or a question. */
export const eventOutcome = pgTable(
  'event_outcome',
  {
    id: pk(),
    // CASCADE: outcomes are part of the meeting record and go when the event is purged.
    eventId: text('event_id')
      .notNull()
      .references(() => event.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: EVENT_OUTCOME_KINDS }).notNull(),
    // Order the review screen shows, as the outcomes appeared in the minutes.
    position: integer('position').notNull(),
    text: text('text').notNull(),
    // The sentence of the minutes the proposal came from, so a reviewer can check it was not invented.
    evidenceQuote: text('evidence_quote'),
    // Null when the AI was unsure: the field is left empty for a human, never guessed (05-events #9).
    assigneeId: text('assignee_id').references(() => user.id, { onDelete: 'set null' }),
    // The name the AI heard but could not match to an account; a hint for the reviewer only.
    assigneeHeard: text('assignee_heard'),
    dueDate: date('due_date', { mode: 'string' }),
    status: text('status', { enum: EVENT_OUTCOME_STATUSES }).notNull().default('draft'),
    // SET NULL: deleting the task later must not erase the record that the meeting decided it.
    taskId: text('task_id').references(() => task.id, { onDelete: 'set null' }),
    confirmedBy: text('confirmed_by').references(() => user.id, { onDelete: 'set null' }),
    confirmedAt: tz('confirmed_at'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    oneOf(t.kind, EVENT_OUTCOME_KINDS),
    oneOf(t.status, EVENT_OUTCOME_STATUSES),
    // Only a task proposal can turn into a task; a decision linked to a task row is a bug.
    check('event_outcome_task_kind_check', sql`${t.kind} = 'task' OR ${t.taskId} IS NULL`),
    // "Confirmed" must say when, so the event can show who confirmed what and since when.
    check(
      'event_outcome_confirmed_at_check',
      sql`${t.status} <> 'confirmed' OR ${t.confirmedAt} IS NOT NULL`,
    ),
    // The review screen reads one event's outcomes in order.
    index('event_outcome_event_id_position_idx').on(t.eventId, t.position),
    // One task comes from at most one outcome: a retried confirm cannot link the same task twice.
    uniqueIndex('event_outcome_task_id_uidx').on(t.taskId).where(sql`${t.taskId} IS NOT NULL`),
    // The note badge counts confirmed task outcomes per event ("Dikonfirmasi (N tugas)").
    index('event_outcome_confirmed_task_idx')
      .on(t.eventId)
      .where(sql`${t.kind} = 'task' AND ${t.status} = 'confirmed'`),
  ],
);

/** A raw source of the minutes (a photo for now) and the text read from it. */
export const eventNoteSource = pgTable(
  'event_note_source',
  {
    id: pk(),
    // SET NULL, not CASCADE, on purpose: after an event is purged the orphan row still tells the
    // sweeper which storage object to delete, so no raw photo outlives its event unnoticed.
    eventId: text('event_id').references(() => event.id, { onDelete: 'set null' }),
    kind: text('kind', { enum: EVENT_NOTE_SOURCE_KINDS }).notNull(),
    status: text('status', { enum: EVENT_NOTE_SOURCE_STATUSES }).notNull().default('pending'),
    // Nulled once the raw object is deleted; the transcript stays as the readable record.
    storageKey: text('storage_key'),
    mime: text('mime').notNull(),
    byteSize: integer('byte_size').notNull(),
    transcript: text('transcript'),
    // Audio only (migration 0039): length and spoken language of the recording, and who confirmed
    // that everyone in the meeting agreed to be recorded.
    durationSeconds: integer('duration_seconds'),
    language: text('language'),
    // Why the last transcription failed (migration 0040); null unless `status` is `failed`.
    errorCode: text('error_code'),
    // Migration 0043: an uploaded file or a live "Rekam rapat" session.
    origin: text('origin', { enum: EVENT_NOTE_SOURCE_ORIGINS }).notNull().default('upload'),
    // Speaker separation after the plain text: null = not attempted (no meeting_speakers slot).
    // A failure keeps the plain text; `speakers_started_at` tells a running job from a dead one.
    speakersStatus: text('speakers_status', { enum: EVENT_NOTE_SPEAKERS_STATUSES }),
    speakersErrorCode: text('speakers_error_code'),
    speakersStartedAt: tz('speakers_started_at'),
    utterances: jsonb('utterances').$type<SpeakerUtterance[]>(),
    speakerCount: integer('speaker_count'),
    // Names the user gave to "Pembicara N", keyed by the speaker number.
    speakerNames: jsonb('speaker_names')
      .$type<Record<string, string>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    consentConfirmedBy: text('consent_confirmed_by').references(() => user.id, {
      onDelete: 'set null',
    }),
    consentConfirmedAt: tz('consent_confirmed_at'),
    uploadedBy: text('uploaded_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    // When the row last changed state; a `pending` row older than the stuck threshold is a read
    // that died with its process, so a retry may claim it again (migration 0032).
    updatedAt: updatedAt(),
    // Raw photos are kept only as long as needed to re-read them; the sweeper deletes after this.
    deleteRawAfter: tz('delete_raw_after').notNull(),
  },
  (t) => [
    oneOf(t.kind, EVENT_NOTE_SOURCE_KINDS),
    oneOf(t.status, EVENT_NOTE_SOURCE_STATUSES),
    oneOf(t.origin, EVENT_NOTE_SOURCE_ORIGINS),
    oneOf(t.speakersStatus, EVENT_NOTE_SPEAKERS_STATUSES),
    // A recording may only be stored once someone confirmed consent; the time stays if the account goes.
    check(
      'event_note_source_audio_consent_check',
      sql`${t.kind} <> 'audio' OR ${t.consentConfirmedAt} IS NOT NULL`,
    ),
    // The event's sources in upload order.
    index('event_note_source_event_id_created_at_idx').on(t.eventId, t.createdAt),
    // The retention sweeper only looks at rows whose raw object still exists.
    index('event_note_source_delete_raw_after_idx')
      .on(t.deleteRawAfter)
      .where(sql`${t.storageKey} IS NOT NULL`),
    // Orphans left by a purged event, swept by age.
    index('event_note_source_orphan_idx').on(t.createdAt).where(sql`${t.eventId} IS NULL`),
    // One open live session per person and event (migration 0044): a second "Rekam rapat" resumes it.
    uniqueIndex('event_note_source_one_live_idx')
      .on(t.eventId, t.uploadedBy)
      .where(sql`${t.status} = 'recording'`),
  ],
);
