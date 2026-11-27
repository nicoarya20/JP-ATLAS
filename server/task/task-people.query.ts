/**
 * People of the Orang filter on the Tugas page (T-06): approved, unbanned members of the live
 * projects the viewer may see, found by name on the server. Everyone who sees a project sees its
 * members, so a Member can pick a teammate and a large team is searched instead of cut at 50.
 * Only `{ id, name }` leaves this file (Q8).
 */
import { and, asc, eq, exists, ilike, inArray, ne, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { projectListScope } from '../access/project.policy';
import type { Principal } from '../access/types';
import { db } from '../db';
import { profile, project, projectMember, user } from '../db/schema';
import { isLive } from '../pm/soft-delete';
import type { Executor } from '../pm/tx';
import { displayNameSql } from '../profile/profile.name';
import { accountActive, likeText } from '../team/account-active';

export const TASK_PEOPLE_LIMIT_DEFAULT = 20;
/** One answer holds at most this many people; typing narrows the rest. */
export const TASK_PEOPLE_LIMIT_MAX = 50;

export type TaskPerson = { id: string; name: string };

export type TaskPeopleInput = {
  /** Part of the name; empty or missing lists everyone visible (A-Z). */
  q?: string;
  limit?: number;
  /** A person already chosen (`?orang=<id>`): returned too, if visible, so the filter shows a name. */
  include?: string;
};

/** Clamps `limit` to 1..TASK_PEOPLE_LIMIT_MAX; a missing or odd value gets the default. */
export function taskPeopleLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) return TASK_PEOPLE_LIMIT_DEFAULT;
  return Math.min(Math.max(Math.floor(limit), 1), TASK_PEOPLE_LIMIT_MAX);
}

const shared = alias(projectMember, 'shared');
const mine = alias(projectMember, 'mine');

/** `user` is a member of a live project the viewer may see (the twin of the task list's `visibleTo`). */
function memberOfVisibleProject(p: Principal, exec: Executor): SQL {
  const scope = projectListScope(p);
  const conds: SQL[] = [eq(shared.userId, user.id), isLive(project)];
  if (scope.kind === 'memberOf') {
    conds.push(
      inArray(
        shared.projectId,
        exec.select({ id: mine.projectId }).from(mine).where(eq(mine.userId, scope.userId)),
      ),
    );
  }
  return exists(
    exec
      .select({ one: sql`1` })
      .from(shared)
      .innerJoin(project, eq(project.id, shared.projectId))
      .where(and(...conds)),
  );
}

async function select(exec: Executor, where: SQL[], limit: number): Promise<TaskPerson[]> {
  return exec
    .select({ id: user.id, name: displayNameSql })
    .from(user)
    .leftJoin(profile, eq(profile.userId, user.id))
    .where(and(...where))
    .orderBy(asc(displayNameSql), asc(user.id))
    .limit(limit);
}

/** People the viewer may filter tasks by, A-Z; the viewer is left out (the filter offers "Saya"). */
export async function listTaskPeople(
  p: Principal,
  input: TaskPeopleInput,
  exec: Executor = db,
): Promise<TaskPerson[]> {
  const base: SQL[] = [accountActive, ne(user.id, p.id), memberOfVisibleProject(p, exec)];
  const q = input.q?.trim();
  const items = await select(
    exec,
    q ? [...base, ilike(displayNameSql, likeText(q))] : base,
    taskPeopleLimit(input.limit),
  );
  const extra = input.include;
  if (!extra || extra === p.id || items.some((i) => i.id === extra)) return items;
  return [...items, ...(await select(exec, [...base, eq(user.id, extra)], 1))];
}
