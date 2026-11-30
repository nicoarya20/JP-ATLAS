/**
 * The create-task capability of the task list response (S2-02), split from `task.query.ts`: of one
 * project for `scope=project`, else "is there any project I can add to".
 */
import { and, eq, inArray, sql } from 'drizzle-orm';
import { type capOf, projectCaps } from '../access/capabilities';
import { atLeast, levelOf } from '../access/level';
import type { Principal } from '../access/types';
import { project, projectMember } from '../db/schema';
import type { Executor } from '../pm/tx';
import type { loadMembership } from '../project/membership.query';
import type { ListTasksInput } from './task.dto';

/** The create-task capability of the response: of one project for `scope=project`, else "is there any project I can add to". */
export async function createTaskCap(
  p: Principal,
  i: ListTasksInput,
  memberships: Awaited<ReturnType<typeof loadMembership>>,
  exec: Executor,
): Promise<{ createTask?: true | NonNullable<ReturnType<typeof capOf>> }> {
  if (i.scope === 'project') {
    const [row] = await exec
      .select({
        id: project.id,
        status: project.status,
        leadId: project.leadId,
        deletedAt: project.deletedAt,
        deletedBy: project.deletedBy,
      })
      .from(project)
      .where(eq(project.id, i.projectId as string));
    // A missing project answers like a hidden one: no capability, no hint that it exists.
    const cap = row ? projectCaps(p, row, memberships.get(row.id) ?? null).createTask : undefined;
    return cap === undefined ? {} : { createTask: cap };
  }
  const anywhere = atLeast(levelOf(p, null), 'admin');
  const [hit] = anywhere
    ? await exec
        .select({ one: sql<number>`1` })
        .from(project)
        .where(sql`${project.deletedAt} IS NULL`)
        .limit(1)
    : await exec
        .select({ one: sql<number>`1` })
        .from(projectMember)
        .innerJoin(project, eq(project.id, projectMember.projectId))
        .where(
          and(
            eq(projectMember.userId, p.id),
            inArray(projectMember.role, ['manager', 'member']),
            sql`${project.deletedAt} IS NULL`,
          ),
        )
        .limit(1);
  return hit ? { createTask: true } : {};
}
