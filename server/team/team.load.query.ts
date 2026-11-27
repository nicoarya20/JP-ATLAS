/**
 * Open-task counts behind the Team pages (S6 M02). Visibility is part of the aggregate, not a
 * filter applied to a finished answer: a person the caller may not count simply never reaches this
 * file, and a project outside the caller's `LoadScope` is counted only into `alsoElsewhere`.
 *
 * One statement per call, whatever the page size, so the Team list stays inside its four-query
 * budget (P7 §5).
 */
import { and, eq, inArray, isNotNull, isNull, or, type SQL, sql } from 'drizzle-orm';
import { type LoadScope, scopeCovers } from '../access/team.policy';
import { db } from '../db';
import { project, task } from '../db/schema';
import { ACTIVE_STATUSES } from '../metrics/task.metrics';
import type { IsoDate } from '../metrics/types';
import { isLive } from '../pm/soft-delete';
import type { Executor } from '../pm/tx';
import type { TeamLoad, TeamTaskRef } from './team.dto';

/** The detail page shows a person's open work, not their whole backlog (P7 §4). */
export const PERSON_TASKS_MAX = 20;

/** One person whose load is wanted, with the projects the caller may count for them. */
export type LoadRequest = { userId: string; scope: LoadScope };

/** Open work in a live project: the SQL twin of `isActive` plus the project's own trash state. */
const openTask = and(
  isLive(task),
  isLive(project),
  inArray(task.status, [...ACTIVE_STATUSES]),
) as SQL;

/** Overdue in SQL: `due_date` strictly before today, so due today is not late (twin of `isOverdue`). */
const overdueOn = (today: IsoDate) => sql`${task.dueDate} < ${today}::date`;

/**
 * Whose a task is on the Team page: its assignee, or, while nobody is assigned, the person who
 * created it (H-I7, the "mine" rule of `mineOf`). The two are counted apart, never summed.
 */
const owner = sql<string>`coalesce(${task.assigneeId}, ${task.createdBy})`;
const assigned = isNotNull(task.assigneeId);
const unassigned = isNull(task.assigneeId);

/**
 * Rows the caller may count, as one predicate: everything of the people whose scope is `all`, and
 * the listed projects of everyone else. Written as a drizzle predicate rather than an `unnest` of
 * id arrays because the page is clamped to 50 people, so the statement stays small and typed.
 * Returns undefined when nobody has a scope, which the caller treats as "ask nothing".
 */
function countable(requests: readonly LoadRequest[]): SQL | undefined {
  const all = requests.filter((r) => 'all' in r.scope).map((r) => r.userId);
  const parts: (SQL | undefined)[] = all.length ? [inArray(owner, all)] : [];
  for (const r of requests) {
    if (!('projectIds' in r.scope) || r.scope.projectIds.size === 0) continue;
    parts.push(and(eq(owner, r.userId), inArray(task.projectId, [...r.scope.projectIds])));
  }
  return parts.length ? (or(...parts) as SQL) : undefined;
}

/** Puts the extra count on a load only when there is one, so a zero never reads as a number to show. */
function withCreated(load: TeamLoad, created: number): TeamLoad {
  if (created > 0) load.createdUnassigned = created;
  return load;
}

const toCount = (v: unknown) => Number(v ?? 0);

/**
 * Open-task counts per person, keyed by user id. People with a scope but no open task get an
 * explicit `{active: 0, overdue: 0}` so the UI shows a number rather than an empty slot; people
 * with no scope are not asked about and are absent from the Map. Unassigned tasks a person created
 * are read in the same statement, grouped under their creator, and land in `createdUnassigned`.
 */
export async function loadForPeople(
  requests: readonly LoadRequest[],
  today: IsoDate,
  exec: Executor = db,
): Promise<Map<string, TeamLoad>> {
  const out = new Map<string, TeamLoad>();
  const wanted = requests.filter((r) => !('none' in r.scope));
  const allowed = countable(wanted);
  if (!allowed) return out;
  for (const r of wanted) out.set(r.userId, { active: 0, overdue: 0 });
  const people = [...out.keys()];
  const rows = await exec
    .select({
      userId: owner,
      active: sql<number>`count(*) FILTER (WHERE ${assigned} AND ${allowed})`,
      overdue: sql<number>`count(*) FILTER (WHERE ${assigned} AND ${allowed} AND ${overdueOn(today)})`,
      created: sql<number>`count(*) FILTER (WHERE ${unassigned} AND ${allowed})`,
      // A project outside the scope is never counted, only acknowledged (D10).
      elsewhere: sql<boolean>`coalesce(bool_or(${assigned} AND NOT (${allowed})), false)`,
    })
    .from(task)
    .innerJoin(project, eq(project.id, task.projectId))
    .where(
      and(
        or(inArray(task.assigneeId, people), and(unassigned, inArray(task.createdBy, people))),
        openTask,
      ),
    )
    .groupBy(owner);
  for (const r of rows) {
    if (!r.userId) continue; // a task with neither assignee nor creator is nobody's
    const load: TeamLoad = { active: toCount(r.active), overdue: toCount(r.overdue) };
    if (r.elsewhere) load.alsoElsewhere = true;
    out.set(r.userId, withCreated(load, toCount(r.created)));
  }
  return out;
}

export type PersonWork = { tasks: TeamTaskRef[]; load: TeamLoad };

/**
 * One person's open tasks and their load, in one statement. Every open task is read and the
 * `LoadScope` is applied in memory through `scopeCovers`, so the counts are exact and
 * `alsoElsewhere` can be told from the rows the viewer may not see; the row set is one person's
 * open work, which the partial indexes on `(assignee_id, ...)` and the unassigned `(created_by, ...)`
 * serve directly. Unassigned tasks they created only feed `createdUnassigned` (H-I7), never `tasks`.
 */
export async function loadPersonWork(
  userId: string,
  scope: LoadScope,
  today: IsoDate,
  exec: Executor = db,
): Promise<PersonWork> {
  const rows = await exec
    .select({
      number: task.number,
      title: task.title,
      status: task.status,
      dueDate: task.dueDate,
      projectId: task.projectId,
      assigneeId: task.assigneeId,
    })
    .from(task)
    .innerJoin(project, eq(project.id, task.projectId))
    .where(
      and(or(eq(task.assigneeId, userId), and(unassigned, eq(task.createdBy, userId))), openTask),
    )
    // Overdue first, then the nearest due date; a task without one comes last (P7 §4).
    .orderBy(
      sql`(${task.dueDate} IS NOT NULL AND ${task.dueDate} < ${today}::date) DESC`,
      sql`${task.dueDate} ASC NULLS LAST`,
      task.number,
    );
  const theirs = rows.filter((r) => r.assigneeId === userId);
  const mine = theirs.filter((r) => scopeCovers(scope, r.projectId));
  const created = rows.filter((r) => r.assigneeId === null && scopeCovers(scope, r.projectId));
  const load: TeamLoad = {
    active: mine.length,
    overdue: mine.filter((r) => r.dueDate !== null && r.dueDate < today).length,
  };
  if (mine.length < theirs.length) load.alsoElsewhere = true;
  return {
    tasks: mine.slice(0, PERSON_TASKS_MAX).map(({ assigneeId: _a, ...t }) => t),
    load: withCreated(load, created.length),
  };
}
