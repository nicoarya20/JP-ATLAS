/**
 * The Inbox cards of overdue work (H-C10, P10 §L4-14). `task_overdue` is written once per task per
 * team-zone day for whoever works on it: the day is the card's `sub`, so the key is
 * `task_overdue:task:<taskId>:<YYYY-MM-DD>` and a second tick on the same day writes nothing. The
 * previous day's card is closed as `superseded` when the new one is due, so a late task holds one
 * open card, never a pile.
 *
 * A card closes on its own whatever changed the task: done (`emitTaskDone`), canceled
 * (`emitTaskTransition` closes every action card), moved out of "late" by a new due date or given to
 * someone else (`settleOverdueCards`, called from the edit hook), or trashed (hidden on read by
 * `refNotTrashed`, then closed by the daily sweep). `task_help_requested` is what "Minta bantuan"
 * sends to the project's managers; it closes when the task is done or canceled, or for one manager
 * once they comment on the task.
 */
import { and, eq, inArray, isNotNull, isNull, lt, type SQL, sql } from 'drizzle-orm';
import { notification, project, projectMember, task } from '../db/schema';
import { ACTIVE_STATUSES } from '../metrics/task.metrics';
import type { IsoDate } from '../metrics/types';
import type { Executor } from '../pm/tx';
import { notify } from './notification.notify';
import type { NotificationKind } from './notification.types';

export const OVERDUE_KIND = 'task_overdue' satisfies NotificationKind;
export const HELP_KIND = 'task_help_requested' satisfies NotificationKind;

/** A late task as the daily tick hands it over: the snapshot the card stores and who gets it. */
export type OverdueTask = {
  id: string;
  number: number;
  title: string;
  projectId: string;
  projectName: string;
  assigneeId: string;
  dueDate: IsoDate;
};

/**
 * True while a task (joined to its project) is late on `today`: live, in an active project, still
 * open and due before today. The same rule as `isOverdue` in the metrics, in SQL.
 */
export const lateTask = (today: IsoDate): SQL =>
  and(
    isNull(task.deletedAt),
    isNull(project.deletedAt),
    eq(project.status, 'active'),
    inArray(task.status, [...ACTIVE_STATUSES]),
    isNotNull(task.dueDate),
    lt(task.dueDate, today),
  ) as SQL;

/** True for an open overdue card whose task is still late and still worked on by its recipient. */
const cardStillLate = (today: IsoDate): SQL => sql`EXISTS (
  SELECT 1 FROM ${task} JOIN ${project} ON ${project.id} = ${task.projectId}
   WHERE ${task.id} = ${notification.refId}
     AND ${task.assigneeId} = ${notification.recipientId}
     AND ${lateTask(today)})`;

const openOverdue = and(
  eq(notification.kind, OVERDUE_KIND),
  eq(notification.refType, 'task'),
  isNull(notification.resolvedAt),
);

/**
 * Closes the open overdue cards that no longer hold (done, canceled, trashed, due date moved, task
 * given to someone else) as `target_closed`; `taskId` narrows it to one task for the edit hook.
 */
export async function settleOverdueCards(
  exec: Executor,
  today: IsoDate,
  at: Date,
  taskId?: string,
): Promise<number> {
  const rows = await exec
    .update(notification)
    .set({ resolvedAt: at, resolvedReason: 'target_closed', updatedAt: at })
    .where(
      and(
        openOverdue,
        taskId ? eq(notification.refId, taskId) : undefined,
        sql`NOT ${cardStillLate(today)}`,
      ),
    )
    .returning({ id: notification.id });
  return rows.length;
}

/** Closes the open cards of earlier days as `superseded`, before today's card replaces them. */
export async function supersedeOverdueCards(
  exec: Executor,
  today: IsoDate,
  at: Date,
): Promise<number> {
  const rows = await exec
    .update(notification)
    .set({ resolvedAt: at, resolvedReason: 'superseded', updatedAt: at })
    .where(and(openOverdue, sql`${notification.dedupeKey} NOT LIKE ${`%:${today}`}`))
    .returning({ id: notification.id });
  return rows.length;
}

/** Today's card for one late task; `notify()` drops it when the key already exists. */
export function emitTaskOverdue(
  exec: Executor,
  t: OverdueTask,
  today: IsoDate,
  at: Date,
  send: typeof notify = notify,
) {
  return send(exec, {
    kind: OVERDUE_KIND,
    recipients: [t.assigneeId],
    actorId: null,
    projectId: t.projectId,
    ref: { type: 'task', id: t.id },
    sub: today,
    payload: { title: t.title, number: t.number, projectName: t.projectName, dueDate: t.dueDate },
    at,
  });
}

/** The managers of a project, the people "Minta bantuan" reaches. */
export async function projectManagers(exec: Executor, projectId: string): Promise<string[]> {
  const rows = await exec
    .select({ id: projectMember.userId })
    .from(projectMember)
    .where(and(eq(projectMember.projectId, projectId), eq(projectMember.role, 'manager')))
    .orderBy(projectMember.userId);
  return rows.map((row) => row.id);
}

/**
 * "Minta bantuan": one card per manager, per requester and per day (`sub`), so pressing it twice
 * does not ring twice. Returns how many managers hold the card now (new or already there).
 */
export async function emitHelpRequested(
  exec: Executor,
  i: {
    by: string;
    task: Pick<OverdueTask, 'id' | 'number' | 'title' | 'projectId' | 'projectName'>;
    today: IsoDate;
    at: Date;
  },
): Promise<number> {
  const managers = await projectManagers(exec, i.task.projectId);
  const r = await notify(exec, {
    kind: HELP_KIND,
    recipients: managers,
    actorId: i.by,
    projectId: i.task.projectId,
    ref: { type: 'task', id: i.task.id },
    sub: `${i.by}:${i.today}`,
    payload: { title: i.task.title, number: i.task.number, projectName: i.task.projectName },
    at: i.at,
  });
  return r.inserted + r.bundled;
}

/** A manager commented on the task: their help-request cards for it are answered. */
export async function answerHelpRequests(
  exec: Executor,
  taskId: string,
  managerId: string,
  at: Date,
): Promise<number> {
  const rows = await exec
    .update(notification)
    .set({ resolvedAt: at, resolvedReason: 'acted', updatedAt: at })
    .where(
      and(
        eq(notification.kind, HELP_KIND),
        eq(notification.refType, 'task'),
        eq(notification.refId, taskId),
        eq(notification.recipientId, managerId),
        isNull(notification.resolvedAt),
      ),
    )
    .returning({ id: notification.id });
  return rows.length;
}
