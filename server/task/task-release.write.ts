/**
 * Releasing someone's open tasks when they stop being able to work in a project (TD-01/PRJ-09):
 * removed from it, or moved to viewer. Called by `member.service` inside the same transaction as
 * the membership change, so the project never shows "Mengerjakan: <nama>" for a person whose
 * "Tugas saya" no longer lists the task. Done and canceled tasks keep their assignee: they are
 * history, not work waiting for someone.
 */
import { and, eq, inArray, sql } from 'drizzle-orm';
import { task, taskActivity } from '../db/schema';
import { emitTaskUnassigned } from '../notification/emit.task';
import type { Executor, Tx } from '../pm/tx';
import { TASK_ACTIVITY } from './task.limits';

/** Statuses whose assignee is still expected to do something. */
export const OPEN_TASK_STATUSES = ['todo', 'in_progress', 'in_review'] as const;

/** Why the assignee was taken off; stored in the `assignee_changed` payload so the history says it. */
export const RELEASE_REASONS = { removed: 'member_removed', demoted: 'member_demoted' } as const;
export type ReleaseReason = (typeof RELEASE_REASONS)[keyof typeof RELEASE_REASONS];

/**
 * Open tasks of `userId` in the project, trashed ones included: a task restored from the Trash
 * must not come back with an assignee who can no longer work on it.
 */
const openOf = (projectId: string, userId: string) =>
  and(
    eq(task.projectId, projectId),
    eq(task.assigneeId, userId),
    inArray(task.status, [...OPEN_TASK_STATUSES]),
  );

/** How many tasks `releaseOpenTasks` would release right now; the T2 dialog states this number. */
export async function countOpenAssigned(
  exec: Executor,
  projectId: string,
  userId: string,
): Promise<number> {
  const [row] = await exec
    .select({ n: sql<number>`count(*)::int` })
    .from(task)
    .where(openOf(projectId, userId));
  return row?.n ?? 0;
}

export type ReleaseInput = {
  projectId: string;
  userId: string;
  reason: ReleaseReason;
  /** Who made the membership change, and their name for `task_activity.actor_name`. */
  by: { id: string; name: string | null };
  /** Whether to tell the person: a removed member loses the project's cards anyway (`emitProjectMemberRemoved`). */
  notify: boolean;
  at?: Date;
};

/**
 * Clears the assignee of every open task of `userId` in the project, writes one `assignee_changed`
 * row per task (`{ from, to: null, reason }`) and, when asked, hands each card over through
 * `emitTaskUnassigned`. One UPDATE and one INSERT whatever the number of tasks; the Inbox hook
 * runs per task because each card belongs to one task. Returns the released task ids.
 */
export async function releaseOpenTasks(tx: Tx, i: ReleaseInput): Promise<string[]> {
  const at = i.at ?? new Date();
  const released = await tx
    .update(task)
    .set({ assigneeId: null, lastActivityAt: at })
    .where(openOf(i.projectId, i.userId))
    .returning({ id: task.id });
  if (released.length === 0) return [];
  const acts = await tx
    .insert(taskActivity)
    .values(
      released.map((r) => ({
        taskId: r.id,
        actorId: i.by.id,
        actorName: i.by.name,
        action: TASK_ACTIVITY.assigneeChanged,
        payload: { from: i.userId, to: null, reason: i.reason },
      })),
    )
    .returning({ id: taskActivity.id, taskId: taskActivity.taskId, action: taskActivity.action });
  if (i.notify) {
    for (const act of acts) {
      await emitTaskUnassigned(tx, act.taskId, { by: i.by.id, acts: [act], was: i.userId, at });
    }
  }
  return released.map((r) => r.id);
}
