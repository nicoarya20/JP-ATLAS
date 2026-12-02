/**
 * Task branch of the project activity feed (H-I3): `task_activity` rows of the project's live tasks
 * that the caller may see, newest first and cut to one page in a single statement. Only the action,
 * the actor and the task's number and title are read: never the payload, so no comment text (or
 * any other free text a task event might carry) can reach the project feed.
 */
import { and, desc, eq, isNull, notInArray, type SQL } from 'drizzle-orm';
import { projectListScope } from '../access/project.policy';
import type { Principal } from '../access/types';
import { task, taskActivity } from '../db/schema';
import { activitySentence } from '../home/home.activity';
import { tServer } from '../i18n/translate';
import { DEFAULT_LOCALE, type Locale } from '../locale';
import type { Executor } from '../pm/tx';
import { TASK_ACTIVITY } from '../task/task.limits';
import { visibleTo } from '../task/task.sql';
import { type ActivityCursor, afterCursor, atKeySql } from './project-activity.cursor';
import { type ActivityItemDto, actorLabel } from './project-activity.dto';

/** Removing a comment is bookkeeping, not news (the same rule as Beranda's Latest Activity). */
const SKIPPED_ACTIONS: string[] = [TASK_ACTIVITY.commentDelete];

export type TaskActivityRow = {
  key: Pick<ActivityCursor, 'at' | 'source'>;
  id: string;
  item: ActivityItemDto;
};

/** Up to `take` task events of `projectId` after `cursor`, each with its merge key. */
export async function taskActivityBranch(
  p: Principal,
  projectId: string,
  take: number,
  cursor: ActivityCursor | null,
  exec: Executor,
  locale: Locale = DEFAULT_LOCALE,
): Promise<TaskActivityRow[]> {
  const after: SQL | undefined = cursor
    ? afterCursor(cursor, 't', taskActivity.createdAt, taskActivity.id)
    : undefined;
  const rows = await exec
    .select({
      id: taskActivity.id,
      action: taskActivity.action,
      actorId: taskActivity.actorId,
      actorName: taskActivity.actorName,
      createdAt: taskActivity.createdAt,
      at: atKeySql(taskActivity.createdAt),
      title: task.title,
      number: task.number,
    })
    .from(taskActivity)
    .innerJoin(task, eq(task.id, taskActivity.taskId))
    .where(
      and(
        eq(task.projectId, projectId),
        // A task in the Trash is never listed, so neither is its history (as in every task read).
        isNull(task.deletedAt),
        visibleTo(projectListScope(p)),
        notInArray(taskActivity.action, SKIPPED_ACTIONS),
        after,
      ),
    )
    .orderBy(desc(taskActivity.createdAt), desc(taskActivity.id))
    .limit(take);
  const someone = tServer(locale, 'projectParts').activityText.someone;
  return rows.map((r) => {
    const actorName = actorLabel(r.actorId, r.actorName);
    return {
      key: { at: r.at, source: 't' },
      id: r.id,
      item: {
        id: r.id,
        source: 'task',
        action: r.action,
        text: activitySentence(r.action, actorName ?? someone, r.title, locale),
        actorId: r.actorId,
        actorName,
        taskNumber: r.number,
        createdAt: r.createdAt.toISOString(),
      },
    };
  });
}
