/**
 * Task list and counts (S2-02). Visibility is decided in SQL (`visibleTo`, the twin of
 * `matchesProjectScope`), so a page never holds a row the viewer may not see, and the number of
 * queries stays constant however many tasks match (the "Tugas saya" budget is at most 6).
 */
import { and, eq, inArray, type SQL, sql } from 'drizzle-orm';
import { projectListScope } from '../access/project.policy';
import type { Principal } from '../access/types';
import { db } from '../db';
import { project, projectPhase, task, taskKind } from '../db/schema';
import { SCHEDULE_GROUPS, type ScheduleGroup, scheduleBounds } from '../metrics/schedule';
import { TASK_STATUSES, type TaskStatus } from '../pm/enums';
import { decodeCursor, encodeCursor } from '../pm/keyset';
import { PAGE_LIMIT_DEFAULT, PAGE_LIMIT_MAX } from '../pm/limits';
import type { Executor } from '../pm/tx';
import { loadMembership } from '../project/membership.query';
import type {
  ListTasksInput,
  ListTasksResult,
  TaskClock,
  TaskCounts,
  TaskListItem,
} from './task.dto';
import { createTaskCap } from './task-list.caps';
import { TASK_SEARCH_MAX, TASK_SORT_DEFAULT } from './task.limits';
import { loadPeople, loadReviewerPools } from './task.lookup.query';
import {
  afterCursor,
  cardColumns,
  groupCase,
  inGroup,
  kindColumns,
  liveTask,
  mineOf,
  onTaskKind,
  onTaskPhase,
  orderBy,
  SORTS,
  taskSearch,
  visibleTo,
} from './task.sql';
import { phaseOf, viewOf } from './task.view';

const clampLimit = (n: number | undefined) =>
  Math.min(Math.max(Math.trunc(n ?? PAGE_LIMIT_DEFAULT), 1), PAGE_LIMIT_MAX);

/** The WHERE conditions the caller's filters add; undefined entries are dropped by `and`. */
function filtersOf(p: Principal, i: ListTasksInput, today: string): (SQL | undefined)[] {
  const q = i.q?.trim().slice(0, TASK_SEARCH_MAX);
  return [
    i.scope === 'mine' ? mineOf(p.id) : undefined,
    // Whenever a project is named, not only for `scope=project`: the Proyek filter of the Tugas page sends it with `mine` and `all`.
    i.projectId ? eq(task.projectId, i.projectId) : undefined,
    i.status?.length ? inArray(task.status, [...i.status]) : undefined,
    i.assigneeId ? eq(task.assigneeId, i.assigneeId) : undefined,
    i.priority?.length ? inArray(task.priority, [...i.priority]) : undefined,
    q ? taskSearch(q) : undefined,
    i.due ? inGroup(i.due, scheduleBounds(today)) : undefined,
  ];
}

/** Rows matching the WHERE, for a numbered page that landed past the last row (its window count is gone). */
async function countMatching(where: SQL | undefined, exec: Executor): Promise<number> {
  const [row] = await exec
    .select({ n: sql<number>`count(*)::int` })
    .from(task)
    .innerJoin(project, eq(project.id, task.projectId))
    .where(where);
  return row?.n ?? 0;
}

/**
 * One page of tasks the principal may see, with labels and `can{}` per row. Keyset by default
 * (`cursor`, what the mobile app reads); `page` switches to a numbered OFFSET page that also
 * answers `total`, counted by the same query (`count(*) OVER ()`). A cursor that is malformed or
 * belongs to another sort answers `BAD_CURSOR`, and `page` with a `cursor` `PAGE_WITH_CURSOR`,
 * instead of throwing.
 */
export async function listTasks(
  p: Principal,
  input: ListTasksInput,
  clock: TaskClock,
  exec: Executor = db,
): Promise<ListTasksResult> {
  if (input.scope === 'project' && !input.projectId) {
    throw new Error('listTasks: scope "project" needs a projectId');
  }
  if (input.page !== undefined && input.cursor !== undefined) {
    return { ok: false, code: 'PAGE_WITH_CURSOR' };
  }
  const sort = input.sort ?? TASK_SORT_DEFAULT;
  const limit = clampLimit(input.limit);
  const pageNo = input.page === undefined ? null : Math.max(Math.trunc(input.page), 1);
  let after: SQL | undefined;
  if (input.cursor !== undefined) {
    const cursor = decodeCursor(input.cursor);
    if (!cursor.ok || !SORTS[sort].valid(cursor.key.sortValue))
      return { ok: false, code: 'BAD_CURSOR' };
    after = afterCursor(sort, cursor.key);
  }

  const where = and(
    liveTask,
    visibleTo(projectListScope(p)),
    ...filtersOf(p, input, clock.today),
    after,
  );
  const rows = await exec
    .select({
      ...cardColumns,
      ...kindColumns,
      startDate: task.startDate,
      sortKey: SORTS[sort].key,
      // The window runs after WHERE and before LIMIT, so every row carries the full match count.
      total: pageNo === null ? sql<number>`0` : sql<number>`(count(*) OVER ())::int`,
    })
    .from(task)
    .innerJoin(project, eq(project.id, task.projectId))
    .innerJoin(taskKind, onTaskKind)
    .leftJoin(projectPhase, onTaskPhase)
    .where(where)
    // `orderBy` ends in `id`, so the order is total and OFFSET pages neither repeat nor skip rows.
    .orderBy(...orderBy(sort))
    // Keyset: one extra row tells whether another page exists without a second count query.
    .limit(pageNo === null ? limit + 1 : limit)
    .offset(pageNo === null ? 0 : (pageNo - 1) * limit);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const nextCursor =
    pageNo === null && rows.length > limit && last ? encodeCursor(last.sortKey, last.id) : null;
  const numbered =
    pageNo === null
      ? {}
      : {
          page: pageNo,
          total: rows[0]?.total ?? (pageNo > 1 ? await countMatching(where, exec) : 0),
        };

  const projectIds = [...new Set(page.map((r) => r.projectId))];
  const [people, memberships, pools] = await Promise.all([
    loadPeople(
      page.map((r) => r.assigneeId),
      exec,
    ),
    loadMembership(p.id, input.projectId ? [...projectIds, input.projectId] : projectIds, exec),
    loadReviewerPools(projectIds, exec),
  ]);
  const caps = await createTaskCap(p, input, memberships, exec);

  const items = page.map((r): TaskListItem => {
    const { labels, can, primary } = viewOf(
      p,
      r,
      memberships.get(r.projectId) ?? null,
      pools.get(r.projectId) ?? { managers: [], adminIds: [] },
      clock,
    );
    return {
      id: r.id,
      number: r.number,
      title: r.title,
      status: r.status,
      priority: r.priority,
      dueDate: r.dueDate,
      startDate: r.startDate,
      assignee: r.assigneeId ? (people.get(r.assigneeId) ?? null) : null,
      project: { id: r.projectId, name: r.projectName, status: r.projectStatus },
      phase: phaseOf(r),
      kind: { id: r.kindId, name: r.kindName, baseKind: r.kindBase },
      labels,
      checklist: { done: r.checklistDone, total: r.checklistTotal },
      primary,
      can,
    };
  });
  return { ok: true, items, nextCursor, caps, ...numbered };
}

/**
 * Counts for the "Tugas saya" tabs in one grouped query: my open tasks per schedule group and all
 * my tasks per status. Covers the same rows as `listTasks` with `scope: 'mine'`.
 */
export async function countTasks(
  p: Principal,
  clock: Pick<TaskClock, 'today'>,
  exec: Executor = db,
): Promise<TaskCounts> {
  const group = groupCase(scheduleBounds(clock.today));
  const rows = await exec
    .select({ status: task.status, group, n: sql<number>`count(*)::int` })
    .from(task)
    .innerJoin(project, eq(project.id, task.projectId))
    .where(and(liveTask, visibleTo(projectListScope(p)), mineOf(p.id)))
    // Ordinals, not the CASE text: its dates are bind parameters, and Postgres cannot match two
    // copies of an expression that carry different placeholders.
    .groupBy(sql`1`, sql`2`);

  const mine = Object.fromEntries(SCHEDULE_GROUPS.map((g) => [g, 0])) as Record<
    ScheduleGroup,
    number
  >;
  const byStatus = Object.fromEntries(TASK_STATUSES.map((s) => [s, 0])) as Record<
    TaskStatus,
    number
  >;
  for (const r of rows) {
    byStatus[r.status] += r.n;
    if (r.group) mine[r.group] += r.n;
  }
  return { mine, byStatus };
}
