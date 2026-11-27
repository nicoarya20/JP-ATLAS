/**
 * Which membership changes release a person's open tasks (TD-01/PRJ-09). Pure: the browser bundle
 * imports it, so the T2 dialog asks for the count exactly when the server will release.
 */
import type { ProjectMemberRole } from '../pm/enums';

/** Roles that may be a task's assignee (viewers cannot do the work, `task-write.check`). */
const WORKS_ON_TASKS: Record<ProjectMemberRole, boolean> = {
  manager: true,
  member: true,
  viewer: false,
};

/** True when moving from `from` to `to` (null = removed from the project) releases open tasks. */
export const releasesTasks = (from: ProjectMemberRole, to: ProjectMemberRole | null): boolean =>
  WORKS_ON_TASKS[from] && (to === null || !WORKS_ON_TASKS[to]);
