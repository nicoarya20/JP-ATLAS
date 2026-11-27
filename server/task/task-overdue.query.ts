/**
 * The late tasks the daily "Terlambat" tick writes cards for (H-C10): open, in an active and live
 * project, with someone working on it, due before today in the team zone. Read in keyset pages by
 * id, so a large backlog never sits in memory at once.
 */
import { and, asc, eq, gt, isNotNull } from 'drizzle-orm';
import { db } from '../db';
import { project, task } from '../db/schema';
import type { IsoDate } from '../metrics/types';
import { lateTask, type OverdueTask } from '../notification/emit.overdue';
import type { Executor } from '../pm/tx';

/** Tasks per page of the tick; each one is a savepoint in `notify()`, so pages stay modest. */
export const OVERDUE_PAGE_SIZE = 200;

/** One page of late tasks after `afterId` (exclusive), in id order. */
export async function selectOverdueTasks(
  today: IsoDate,
  afterId: string | null,
  limit: number = OVERDUE_PAGE_SIZE,
  exec: Executor = db,
): Promise<OverdueTask[]> {
  const rows = await exec
    .select({
      id: task.id,
      number: task.number,
      title: task.title,
      projectId: task.projectId,
      projectName: project.name,
      assigneeId: task.assigneeId,
      dueDate: task.dueDate,
    })
    .from(task)
    .innerJoin(project, eq(project.id, task.projectId))
    .where(
      and(lateTask(today), isNotNull(task.assigneeId), afterId ? gt(task.id, afterId) : undefined),
    )
    .orderBy(asc(task.id))
    .limit(limit);
  // The filter guarantees both columns; the narrowing is for the type only.
  return rows.flatMap((r) =>
    r.assigneeId && r.dueDate ? [{ ...r, assigneeId: r.assigneeId, dueDate: r.dueDate }] : [],
  );
}
