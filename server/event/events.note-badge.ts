/**
 * The minutes badge of an event (05-events #10): Belum ada · Draf · Menunggu dikonfirmasi ·
 * Dikonfirmasi (N tugas). Computed, never stored: the state comes from `event_note.status` and N
 * from the confirmed task outcomes, counted by a correlated subquery that the partial index
 * `event_outcome_confirmed_task_idx` answers without touching the other outcomes.
 *
 * The list and the detail select their note columns from here, so `events.query.ts` stays a reader.
 */
import { and, count, eq, isNotNull, sql } from 'drizzle-orm';
import { db } from '../db';
import { event, eventNote, eventOutcome } from '../db/schema';
import type { EventNoteStatus } from '../pm/enums';
import type { Executor } from '../pm/tx';

/** Every state the badge can show; `none` = nobody has written minutes yet. */
export const EVENT_NOTE_BADGES = ['none', 'draft', 'waiting_confirm', 'confirmed'] as const;
export type EventNoteBadgeState = (typeof EVENT_NOTE_BADGES)[number];

/** The badge with its task count; `tasks` is only worded by the UI once the state is `confirmed`. */
export type EventNoteBadge = { state: EventNoteBadgeState; tasks: number };

/** The badge state of an event: "Belum ada" when there is no document at all, else its status. */
export const noteBadgeState = (status: EventNoteStatus | null): EventNoteBadgeState =>
  status ?? 'none';

/** The badge of an event from its note status (null = no minutes) and its confirmed task count. */
export const noteBadge = (status: EventNoteStatus | null, tasks: number): EventNoteBadge => ({
  state: noteBadgeState(status),
  tasks,
});

/**
 * Outcomes that became tasks: the only ones the badge counts. `task_id IS NOT NULL` leaves out a
 * confirmed task outcome whose task was purged (`ON DELETE SET NULL`), so N is tasks that exist.
 */
const confirmedTask = and(
  eq(eventOutcome.kind, 'task'),
  eq(eventOutcome.status, 'confirmed'),
  isNotNull(eventOutcome.taskId),
);

/** How many confirmed task outcomes the event of the current row has; a correlated subquery. */
export const confirmedTaskCount = sql<number>`(
  SELECT count(*)::int FROM ${eventOutcome}
  WHERE ${eventOutcome.eventId} = ${event.id} AND ${confirmedTask})`;

/** The note columns a list row selects; needs `LEFT JOIN event_note ON event_note.event_id = event.id`. */
export const noteListColumns = {
  noteStatus: eventNote.status,
  // A cleared draft is a row with only whitespace; only minutes with words mark the row (H-I8).
  hasNote: sql<boolean>`coalesce(${eventNote.body} ~ '\\S', false)`,
  noteTasks: confirmedTaskCount,
} as const;

/** The confirmed task count of one event, for the detail read. */
export async function loadConfirmedTaskCount(
  eventId: string,
  exec: Executor = db,
): Promise<number> {
  const [row] = await exec
    .select({ n: count() })
    .from(eventOutcome)
    .where(and(eq(eventOutcome.eventId, eventId), confirmedTask));
  return row?.n ?? 0;
}
