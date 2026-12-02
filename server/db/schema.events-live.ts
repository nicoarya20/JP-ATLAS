/**
 * Live meeting recording chunks (event_note_live_chunk), migration 0043. While "Rekam rapat" runs
 * the browser sends two streams for one `event_note_source` row: short `piece`s that are turned
 * into text one by one, and `part`s of one continuous recording that are joined into the playable
 * file when the meeting ends. Enum columns are `text` + CHECK, tuples in `server/pm/enums.ts`.
 */
import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { EVENT_NOTE_LIVE_CHUNK_KINDS, EVENT_NOTE_LIVE_CHUNK_STATUSES } from '../pm/enums';
import { createdAt, oneOf, pk, updatedAt } from './schema.columns';
import { eventNoteSource } from './schema.events-outcome';

/** One uploaded chunk of a live recording; a retried upload of the same `seq` hits the unique index. */
export const eventNoteLiveChunk = pgTable(
  'event_note_live_chunk',
  {
    id: pk(),
    // CASCADE: chunks only exist to build their recording; the sweeper deletes their objects first.
    sourceId: text('source_id')
      .notNull()
      .references(() => eventNoteSource.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: EVENT_NOTE_LIVE_CHUNK_KINDS }).notNull(),
    // Position in its stream, from 0; pieces and parts are numbered separately.
    seq: integer('seq').notNull(),
    // Nulled once the object is deleted (a piece after its text, a part after the join).
    storageKey: text('storage_key'),
    byteSize: integer('byte_size').notNull(),
    // Piece only: where it starts in the meeting, so texts can be ordered and overlap trimmed.
    startMs: integer('start_ms'),
    status: text('status', { enum: EVENT_NOTE_LIVE_CHUNK_STATUSES }).notNull().default('pending'),
    transcript: text('transcript'),
    errorCode: text('error_code'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    oneOf(t.kind, EVENT_NOTE_LIVE_CHUNK_KINDS),
    oneOf(t.status, EVENT_NOTE_LIVE_CHUNK_STATUSES),
    check('event_note_live_chunk_seq_check', sql`${t.seq} >= 0`),
    // One row per position: a resent chunk finds the stored one instead of adding a duplicate. It
    // also serves every lookup by recording (source_id leads), so no separate index is needed.
    uniqueIndex('event_note_live_chunk_source_kind_seq_uidx').on(t.sourceId, t.kind, t.seq),
  ],
);
