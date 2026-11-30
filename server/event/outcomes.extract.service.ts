/**
 * "Pilah dengan AI" (05-events #8 #9): sorts the saved minutes into outcome drafts and replaces the
 * open drafts of the event with them. The provider is called OUTSIDE any transaction (it can take
 * a minute); the write afterwards re-checks under `FOR UPDATE` that the minutes did not move on and
 * were not confirmed meanwhile, so a slow answer never overwrites newer text.
 *
 * The minutes' `updated_at` is their optimistic-lock version and is never bumped here: an editor
 * still open on the same text keeps a valid lock. `extracted_version` copies it in SQL, so the
 * "stale" check compares microseconds, not a rounded JS Date.
 *
 * Logs carry ids and counts only, never the minutes or an outcome text (C-LOG-1).
 */
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { canExtractOutcomes } from '../access/event-outcome.policy';
import type { Principal } from '../access/types';
import * as outcomesAi from '../ai/meeting-outcomes.service';
import { checkMeetingAiRate } from '../ai/meeting-photo.service';
import { db } from '../db';
import { eventNote, eventOutcome } from '../db/schema';
import { logger } from '../logger';
import { isoDateIn } from '../metrics/dates';
import type { PmCode } from '../pm/errors';
import { type Executor, inTx } from '../pm/tx';
import type { EventClock } from './events.dto';
import { type ExtractOutcomesResponse, OUTCOME_MESSAGES } from './outcomes.dto';
import {
  apiCodeOf,
  hasOpenDrafts,
  loadNoteState,
  loadOutcomeContext,
  loadOutcomeRows,
  loadProjectPeople,
  toOutcomeViews,
} from './outcomes.query';

export type ExtractInput = { eventId: string; baseUpdatedAt: string };

/** A refusal the route maps through `fail`, an AI failure, a rate limit, or the new list. */
export type ExtractServiceResult =
  | { ok: true; value: ExtractOutcomesResponse }
  | { ok: false; kind: 'refused'; code: PmCode; error?: string }
  | { ok: false; kind: 'ai'; reason: outcomesAi.ExtractFailure }
  | { ok: false; kind: 'rate'; retryAfterSeconds: number };

const refused = (code: PmCode, error?: string): ExtractServiceResult => ({
  ok: false,
  kind: 'refused',
  code,
  ...(error ? { error } : {}),
});

/** The stored version equals the client's, truncated to ms (the client only ever saw ms). */
const atVersion = (base: Date) =>
  sql<boolean>`date_trunc('milliseconds', ${eventNote.updatedAt}) = ${base.toISOString()}::timestamptz`;

type NoteForExtract = { body: string; status: string; current: boolean };

/** The saved minutes and whether they are still at `base`; `lock` takes the row lock. */
async function loadNoteAt(
  eventId: string,
  base: Date,
  exec: Executor,
  lock: boolean,
): Promise<NoteForExtract | undefined> {
  const q = exec
    .select({ body: eventNote.body, status: eventNote.status, current: atVersion(base) })
    .from(eventNote)
    .where(eq(eventNote.eventId, eventId));
  const [row] = await (lock ? q.for('update') : q);
  return row;
}

/** Sorts the saved minutes of one event into outcome drafts; see `ExtractServiceResult`. */
export async function extractEventOutcomes(
  p: Principal,
  input: ExtractInput,
  clock: EventClock,
): Promise<ExtractServiceResult> {
  const base = new Date(input.baseUpdatedAt);
  if (Number.isNaN(base.getTime())) return refused('VALIDATION', OUTCOME_MESSAGES.badBase);
  const c = await loadOutcomeContext(p, input.eventId);
  if (!c) return refused('NOT_FOUND');
  // Re-running over open drafts replaces someone's review, so it needs the confirm right too.
  const drafts = hasOpenDrafts(await loadOutcomeRows(input.eventId));
  const d = canExtractOutcomes(p, c.subject, c.project, c.m, drafts);
  if (!d.ok) return refused(apiCodeOf(d.code));
  if (c.row.canceledAt) return refused('EVENT_CANCELED', OUTCOME_MESSAGES.canceled);
  const projectId = c.row.projectId;
  if (!projectId) return refused('EVENT_NO_PROJECT');

  const note = await loadNoteAt(input.eventId, base, db, false);
  if (!note) return { ok: false, kind: 'ai', reason: 'empty' };
  if (!note.current) return refused('NOTE_CONFLICT');
  if (note.status === 'confirmed') return refused('WRONG_STATE', OUTCOME_MESSAGES.confirmed);
  // Checked before the rate limit so an empty box does not spend the caller's AI quota.
  if (!note.body.trim()) return { ok: false, kind: 'ai', reason: 'empty' };
  const rate = checkMeetingAiRate(p.id);
  if (rate.limited) return { ok: false, kind: 'rate', retryAfterSeconds: rate.retryAfterSeconds };

  const people = await loadProjectPeople(projectId, input.eventId);
  // Called through the module namespace so a test can stub the provider call with `spyOn`.
  const ai = await outcomesAi.extractOutcomes(
    {
      noteText: note.body,
      eventTitle: c.row.title,
      meetingDate: isoDateIn(c.row.startsAt, clock.timeZone),
      today: clock.today,
      people,
    },
    { userId: p.id, eventId: input.eventId },
  );
  if (!ai.ok) return { ok: false, kind: 'ai', reason: ai.reason };

  return inTx(async (tx) => {
    const locked = await loadNoteAt(input.eventId, base, tx, true);
    if (!locked?.current) return refused('NOTE_CONFLICT');
    if (locked.status === 'confirmed') return refused('WRONG_STATE', OUTCOME_MESSAGES.confirmed);
    // The AI call took a while: the event may have been cancelled, or drafts may have appeared
    // (a first extraction racing another), so the policy runs again on what is locked now.
    const now = await loadOutcomeContext(p, input.eventId, tx);
    if (!now) return refused('NOT_FOUND');
    if (now.row.canceledAt) return refused('EVENT_CANCELED', OUTCOME_MESSAGES.canceled);
    const again = hasOpenDrafts(await loadOutcomeRows(input.eventId, tx, true));
    const still = canExtractOutcomes(p, now.subject, now.project, now.m, again);
    if (!still.ok) return refused(apiCodeOf(still.code));
    // Confirmed rows and rows that already became a task are the record; only open drafts go.
    const removed = await tx
      .delete(eventOutcome)
      .where(
        and(
          eq(eventOutcome.eventId, input.eventId),
          isNull(eventOutcome.taskId),
          ne(eventOutcome.status, 'confirmed'),
        ),
      )
      .returning({ id: eventOutcome.id });
    const kept = await loadOutcomeRows(input.eventId, tx);
    const start = kept.reduce((max, r) => Math.max(max, r.position + 1), 0);
    if (ai.items.length > 0) {
      await tx.insert(eventOutcome).values(
        ai.items.map((it, i) => ({
          eventId: input.eventId,
          kind: it.kind,
          position: start + i,
          text: it.text,
          evidenceQuote: it.evidenceQuote,
          assigneeId: it.assigneeId,
          assigneeHeard: it.assigneeHeard,
          dueDate: it.dueDate,
          createdBy: p.id,
        })),
      );
    }
    // Same pattern as `setNoteStatusKeepingVersion`: `updated_at` is assigned to itself so the lock
    // version stays put; `extracted_version` copies it in SQL to keep its microseconds.
    await tx
      .update(eventNote)
      .set({
        status: 'waiting_confirm',
        extractedVersion: sql`${eventNote.updatedAt}`,
        outcomesRevision: sql`${eventNote.outcomesRevision} + 1`,
        updatedAt: sql`${eventNote.updatedAt}`,
      })
      .where(eq(eventNote.eventId, input.eventId));
    const [rows, noteView] = await Promise.all([
      loadOutcomeRows(input.eventId, tx),
      loadNoteState(input.eventId, tx),
    ]);
    logger.info(
      {
        eventId: input.eventId,
        actorId: p.id,
        items: ai.items.length,
        removed: removed.length,
        kept: kept.length,
      },
      'meeting outcomes extracted into drafts',
    );
    const items = await toOutcomeViews(rows, clock.today, tx);
    return { ok: true, value: { items, note: noteView } } as const;
  });
}
