/**
 * People of the Orang filter on the Tugas page (T-06), found by name on the server. The rule is the
 * Team list's own (`teamContext` + `peopleVisibleTo`, like `GET /events/people`): a Member finds the
 * people they share a live project with, an Admin anyone active. A large team is searched instead of
 * cut at 50. Only `{ id, name }` leaves this file (Q8).
 */
import { and, asc, eq, ilike, ne, type SQL } from 'drizzle-orm';
import type { Principal } from '../access/types';
import { db } from '../db';
import { profile, user } from '../db/schema';
import type { Executor } from '../pm/tx';
import { displayNameSql } from '../profile/profile.name';
import { accountActive, likeText } from '../team/account-active';
import { peopleVisibleTo, teamContext } from '../team/team.sql';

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
  const ctx = await teamContext(p, undefined, exec);
  const visible = peopleVisibleTo(p, ctx);
  const base: SQL[] = [accountActive, ne(user.id, p.id), ...(visible ? [visible] : [])];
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
