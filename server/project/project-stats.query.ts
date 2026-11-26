/**
 * Headline counts above the project list: how many projects the caller can see, how many run, how
 * many are done and how many need a look. Counts follow the scope only (not search or status), so
 * the tiles stay a stable overview while the list below is filtered.
 */
import { count } from 'drizzle-orm';
import type { RequestedListScope } from '../access/project.policy';
import type { Principal } from '../access/types';
import { db } from '../db';
import { project } from '../db/schema';
import type { ProjectStatus } from '../pm/enums';
import type { Executor } from '../pm/tx';
import { listProjects, visibleProjectsWhere } from './project-list.query';

export type ProjectStats = {
  total: number;
  active: number;
  completed: number;
  /** Active projects at risk or late: the same set the "Perlu perhatian" filter shows. */
  attention: number;
};

/** One grouped count plus the attention scan the list filter already uses; never per project. */
export async function projectStats(
  p: Principal,
  scope: RequestedListScope,
  now: Date,
  exec: Executor = db,
): Promise<ProjectStats> {
  const [rows, attention] = await Promise.all([
    exec
      .select({ status: project.status, n: count() })
      .from(project)
      .where(visibleProjectsWhere(p, scope, exec))
      .groupBy(project.status),
    // `limit: 0` keeps only the total: the condition is computed in code, so this reuses that path.
    listProjects(p, { scope, attention: true, limit: 0, offset: 0, now }, exec),
  ]);
  const by = new Map<ProjectStatus, number>(rows.map((r) => [r.status, r.n]));
  return {
    total: rows.reduce((n, r) => n + r.n, 0),
    active: by.get('active') ?? 0,
    completed: by.get('completed') ?? 0,
    attention: attention.total,
  };
}
