/**
 * "Ubah" and "Abaikan" / "Kembalikan" on one meeting outcome (05-events #8 #18, screen ⑥). Only who
 * may confirm the outcomes may edit them (`canConfirmOutcomes`), and only while neither the item
 * nor the minutes are confirmed. Every edit bumps `event_note.outcomes_revision`, so a reviewer who
 * confirms from an older list is told the list changed (409 `OUTCOMES_CHANGED`); the minutes'
 * `updated_at` (the editor's lock) is left alone.
 *
 * Logs carry ids only: the outcome text quotes the minutes (C-LOG-1).
 */
import { and, eq, sql } from 'drizzle-orm';
import { canConfirmOutcomes } from '../access/event-outcome.policy';
import type { Principal } from '../access/types';
import { MEETING_OUTCOME_TASK_TEXT_MAX, MEETING_OUTCOME_TEXT_MAX } from '../ai/meeting.limits';
import { eventNote, eventOutcome } from '../db/schema';
import { logger } from '../logger';
import type { PmCode } from '../pm/errors';
import { inTx } from '../pm/tx';
import { checkWorker } from '../task/task-write.check';
import {
  OUTCOME_MESSAGES,
  type PatchOutcomeInput,
  type PatchOutcomeResponse,
} from './outcomes.dto';
import {
  apiCodeOf,
  loadNoteState,
  loadOutcomeContext,
  type OutcomeRow,
  toOutcomeViews,
} from './outcomes.query';

export type PatchOutcomeResult =
  | { ok: true; value: PatchOutcomeResponse }
  | { ok: false; code: PmCode; error?: string };

const refused = (code: PmCode, error?: string): PatchOutcomeResult => ({
  ok: false,
  code,
  ...(error ? { error } : {}),
});

/** A real calendar day in `YYYY-MM-DD` (the schema already checked the shape). */
export const isCalendarDate = (d: string): boolean => {
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};

/** The columns the patch writes, or a refusal for a field the user has to fix. */
function changesOf(
  patch: PatchOutcomeInput,
  current: OutcomeRow,
): Partial<OutcomeRow> | PatchOutcomeResult {
  const out: Partial<OutcomeRow> = {};
  const kind = patch.kind ?? current.kind;
  if (patch.kind !== undefined) out.kind = patch.kind;
  if (patch.text !== undefined || patch.kind !== undefined) {
    const text = (patch.text ?? current.text).replace(/\s+/g, ' ').trim();
    const max = kind === 'task' ? MEETING_OUTCOME_TASK_TEXT_MAX : MEETING_OUTCOME_TEXT_MAX;
    if (!text) return refused('VALIDATION', OUTCOME_MESSAGES.emptyText);
    if (text.length > max) return refused('VALIDATION', OUTCOME_MESSAGES.textTooLong(max));
    out.text = text;
  }
  if (patch.dueDate !== undefined) {
    if (patch.dueDate !== null && !isCalendarDate(patch.dueDate)) {
      return refused('VALIDATION', OUTCOME_MESSAGES.badDate);
    }
    out.dueDate = patch.dueDate;
  }
  if (patch.assigneeId !== undefined) out.assigneeId = patch.assigneeId;
  if (patch.status !== undefined) out.status = patch.status;
  return out;
}

/** Edits one outcome of an event; see `PatchOutcomeResult`. */
export async function patchOutcome(
  p: Principal,
  input: { eventId: string; outcomeId: string; patch: PatchOutcomeInput },
  today: string,
): Promise<PatchOutcomeResult> {
  const c = await loadOutcomeContext(p, input.eventId);
  if (!c) return refused('NOT_FOUND');
  const d = canConfirmOutcomes(p, c.subject, c.project, c.m);
  if (!d.ok) return refused(apiCodeOf(d.code));
  const projectId = c.row.projectId;
  if (!projectId) return refused('EVENT_NO_PROJECT');

  return inTx(async (tx) => {
    // The note lock first, the same order confirm takes, so the two cannot deadlock.
    const note = await loadNoteState(input.eventId, tx, true);
    if (note.status === 'confirmed') return refused('WRONG_STATE', OUTCOME_MESSAGES.confirmed);
    const [current] = await tx
      .select()
      .from(eventOutcome)
      .where(and(eq(eventOutcome.id, input.outcomeId), eq(eventOutcome.eventId, input.eventId)))
      .for('update');
    if (!current) return refused('NOT_FOUND');
    if (current.status === 'confirmed' || current.taskId !== null) {
      return refused('WRONG_STATE', OUTCOME_MESSAGES.confirmed);
    }
    const changes = changesOf(input.patch, current);
    if ('ok' in changes) return changes as PatchOutcomeResult;
    if (changes.assigneeId) {
      const bad = await checkWorker(tx, projectId, changes.assigneeId);
      if (bad) return bad;
    }
    const [row] = await tx
      .update(eventOutcome)
      .set(changes)
      .where(eq(eventOutcome.id, current.id))
      .returning();
    if (!row)
      throw new Error(`Outcome ${current.id} of event ${input.eventId} vanished under lock`);
    // `updated_at` assigned to itself: the minutes' editor keeps a valid lock (see note-status).
    const [bumped] = await tx
      .update(eventNote)
      .set({
        outcomesRevision: sql`${eventNote.outcomesRevision} + 1`,
        updatedAt: sql`${eventNote.updatedAt}`,
      })
      .where(eq(eventNote.eventId, input.eventId))
      .returning({ revision: eventNote.outcomesRevision });
    logger.info(
      { eventId: input.eventId, outcomeId: row.id, actorId: p.id, fields: Object.keys(changes) },
      'meeting outcome edited',
    );
    const [item] = await toOutcomeViews([row], today, tx);
    if (!item) throw new Error(`Outcome ${row.id} could not be shown after its edit`);
    return { ok: true, value: { item, revision: bumped?.revision ?? note.revision } };
  });
}
