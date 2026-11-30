/**
 * "Buat N tugas" (05-events #8 #18, screen ⑥ → ⑦): turns the draft task outcomes of a meeting into
 * tasks of the event's project, all or nothing, and closes the minutes. Nothing becomes a task
 * before this call (#8).
 *
 * One transaction, the project row locked first and the minutes row next (the Trash purge's order):
 * a second confirm racing the first waits on those locks, then finds the minutes confirmed and answers the same list as a replay instead of creating
 * the tasks twice. A refused task (e.g. an assignee who left the project meanwhile) throws, so every
 * task already inserted in this call rolls back with it, and the route answers 422 with the outcome.
 * An empty assignee or due date never blocks (user decision); only an empty title does.
 *
 * The minutes' `updated_at` is kept (`setNoteStatusKeepingVersion`). Logs carry ids and counts only.
 */
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { canViewEvent } from '../access/event.policy';
import { canConfirmOutcomes } from '../access/event-outcome.policy';
import type { Principal } from '../access/types';
import { eventOutcome, project } from '../db/schema';
import { logger } from '../logger';
import type { PmCode } from '../pm/errors';
import { inTx, type Tx } from '../pm/tx';
import { insertTask } from '../task/task.create';
import type { TaskClock } from '../task/task.dto';
import type { TaskAuthor } from '../task/task.service';
import type { Refusal } from '../task/task-write.check';
import { setNoteStatusKeepingVersion } from './events.note-status';
import { type ConfirmOutcomesResponse, OUTCOME_MESSAGES } from './outcomes.dto';
import {
  apiCodeOf,
  loadCreatedTasks,
  loadNoteState,
  loadOutcomeContext,
  loadOutcomeRows,
  type OutcomeRow,
  toOutcomeViews,
} from './outcomes.query';

export type ConfirmResult =
  | { ok: true; value: ConfirmOutcomesResponse }
  | {
      ok: false;
      code: PmCode;
      error?: string;
      /** The outcome whose task was refused. */
      outcomeId?: string;
      /** The task write's own code for that refusal. */
      reason?: PmCode;
      /** Fresh data for a 409 `OUTCOMES_CHANGED`, so the screen can redraw without a reload. */
      fresh?: Omit<ConfirmOutcomesResponse, 'replayed'>;
    };

/** Thrown inside the transaction to roll back every task of this confirm. */
class TaskRefused extends Error {
  constructor(
    readonly outcomeId: string,
    readonly refusal: Refusal,
  ) {
    super(`Task for outcome ${outcomeId} refused with ${refusal.code}`);
  }
}

/** The response body as it stands inside `tx` (after the write, or for a replay). */
async function snapshot(
  tx: Tx,
  eventId: string,
  today: string,
): Promise<Omit<ConfirmOutcomesResponse, 'replayed'>> {
  const rows = await loadOutcomeRows(eventId, tx);
  const [items, createdTasks, note] = await Promise.all([
    toOutcomeViews(rows, today, tx),
    loadCreatedTasks(rows, tx),
    loadNoteState(eventId, tx),
  ]);
  return { items, createdTasks, note };
}

const descriptionOf = (r: OutcomeRow) =>
  r.evidenceQuote ? `Dari notulensi: “${r.evidenceQuote}”` : null;

/** Creates the task of one draft and links it; any refusal throws to roll everything back. */
async function confirmTaskOutcome(
  tx: Tx,
  author: TaskAuthor,
  r: OutcomeRow,
  ctx: { projectId: string; eventTitle: string; clock: TaskClock },
): Promise<void> {
  const written = await insertTask(
    tx,
    author,
    {
      projectId: ctx.projectId,
      title: r.text,
      assigneeId: r.assigneeId,
      dueDate: r.dueDate,
      description: descriptionOf(r),
      origin: { eventId: r.eventId, eventTitle: ctx.eventTitle, confirmedByName: author.name },
    },
    ctx.clock,
  );
  if (!written.ok) throw new TaskRefused(r.id, written);
  const linked = await tx
    .update(eventOutcome)
    .set({
      taskId: written.id,
      status: 'confirmed',
      confirmedBy: author.principal.id,
      confirmedAt: ctx.clock.now,
    })
    .where(and(eq(eventOutcome.id, r.id), isNull(eventOutcome.taskId)))
    .returning({ id: eventOutcome.id });
  if (linked.length === 0) throw new Error(`Outcome ${r.id} was linked to a task meanwhile`);
}

/** Confirms the outcomes of one event into tasks; see `ConfirmResult`. */
export async function confirmOutcomes(
  author: TaskAuthor,
  input: { eventId: string; revision: number },
  clock: TaskClock,
): Promise<ConfirmResult> {
  const p: Principal = author.principal;
  try {
    return await inTx(async (tx): Promise<ConfirmResult> => {
      const c = await loadOutcomeContext(p, input.eventId, tx);
      if (!c) return { ok: false, code: 'NOT_FOUND' };
      const view = canViewEvent(p, c.subject, c.m);
      if (!view.ok) return { ok: false, code: apiCodeOf(view.code) };
      // Project row first, then the minutes: the same order as the Trash purge
      // (`trash.purge-item.service.ts`), so the two never deadlock. The project lock also keeps a
      // Trash move or a role change from landing halfway through the tasks.
      if (c.row.projectId) {
        await tx
          .select({ id: project.id })
          .from(project)
          .where(eq(project.id, c.row.projectId))
          .for('update');
      }
      const note = await loadNoteState(input.eventId, tx, true);
      if (note.status === 'confirmed') {
        return {
          ok: true,
          value: { ...(await snapshot(tx, input.eventId, clock.today)), replayed: true },
        };
      }
      const locked = await loadOutcomeContext(p, input.eventId, tx);
      if (!locked) return { ok: false, code: 'NOT_FOUND' };
      // Moved to another project before our lock: the one we hold is not the one to write to.
      if (locked.row.projectId !== c.row.projectId) {
        return {
          ok: false,
          code: 'OUTCOMES_CHANGED',
          fresh: await snapshot(tx, input.eventId, clock.today),
        };
      }
      const d = canConfirmOutcomes(p, locked.subject, locked.project, locked.m);
      if (!d.ok) return { ok: false, code: apiCodeOf(d.code) };
      const projectId = locked.row.projectId;
      if (!projectId) return { ok: false, code: 'EVENT_NO_PROJECT' };
      // Stale minutes (edited after the sort) may still be confirmed on purpose: the review screen
      // warns about it, and the person confirming decides.
      if (note.status !== 'waiting_confirm') {
        return { ok: false, code: 'WRONG_STATE', error: OUTCOME_MESSAGES.notWaiting };
      }
      if (note.revision !== input.revision) {
        return {
          ok: false,
          code: 'OUTCOMES_CHANGED',
          fresh: await snapshot(tx, input.eventId, clock.today),
        };
      }

      const rows = await loadOutcomeRows(input.eventId, tx, true);
      const drafts = rows.filter((r) => r.status === 'draft');
      const ctx = { projectId, eventTitle: locked.row.title, clock };
      for (const r of drafts.filter((x) => x.kind === 'task')) {
        await confirmTaskOutcome(tx, author, r, ctx);
      }
      const others = drafts.filter((x) => x.kind !== 'task');
      if (others.length > 0) {
        await tx
          .update(eventOutcome)
          .set({ status: 'confirmed', confirmedBy: p.id, confirmedAt: clock.now })
          .where(
            inArray(
              eventOutcome.id,
              others.map((r) => r.id),
            ),
          );
      }
      await setNoteStatusKeepingVersion(
        input.eventId,
        { status: 'confirmed', confirmedBy: p.id, confirmedAt: clock.now },
        tx,
      );
      logger.info(
        {
          eventId: input.eventId,
          actorId: p.id,
          tasks: drafts.length - others.length,
          others: others.length,
          discarded: rows.filter((r) => r.status === 'discarded').length,
        },
        'meeting outcomes confirmed',
      );
      return {
        ok: true,
        value: { ...(await snapshot(tx, input.eventId, clock.today)), replayed: false },
      };
    });
  } catch (e) {
    if (!(e instanceof TaskRefused)) throw e;
    logger.warn(
      { eventId: input.eventId, outcomeId: e.outcomeId, actorId: p.id, reason: e.refusal.code },
      'meeting outcome task refused, confirm rolled back',
    );
    return {
      ok: false,
      code: 'VALIDATION',
      error: e.refusal.error ?? OUTCOME_MESSAGES.taskRefused,
      outcomeId: e.outcomeId,
      reason: e.refusal.code,
    };
  }
}
