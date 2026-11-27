/**
 * The number the T2 "Keluarkan"/"Ubah peran" dialog states before the change (TD-01/PRJ-09):
 * how many open tasks of a member would lose their assignee. Same visibility as the member list,
 * because anyone who sees the project already sees who works on its tasks.
 */
import { and, eq } from 'drizzle-orm';
import { canViewProject } from '../access/project.policy';
import type { Principal } from '../access/types';
import { db } from '../db';
import { projectMember } from '../db/schema';
import type { Executor } from '../pm/tx';
import { countOpenAssigned } from '../task/task-release.write';
import { loadMembership } from './membership.query';
import { loadProject } from './project-rows.query';

/** Open tasks of `userId` in the project; null when the caller cannot see it or they are not a member. */
export async function countMemberOpenTasks(
  p: Principal,
  projectId: string,
  userId: string,
  exec: Executor = db,
): Promise<number | null> {
  const row = await loadProject(exec, projectId);
  if (!row) return null;
  const mine = (await loadMembership(p.id, [projectId], exec)).get(projectId) ?? null;
  if (!canViewProject(p, row, mine).ok) return null;
  const [target] = await exec
    .select({ userId: projectMember.userId })
    .from(projectMember)
    .where(and(eq(projectMember.projectId, projectId), eq(projectMember.userId, userId)));
  if (!target) return null;
  return countOpenAssigned(exec, projectId, userId);
}
