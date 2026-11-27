/**
 * The open-task count the member T2 dialogs state before a removal or a move to viewer (TD-01):
 * those tasks lose their assignee in the same write.
 */
import { client } from '~/lib/eden';
import { unwrap } from '~/lib/projects-api';

/** `GET /api/app/projects/:id/members/:userId/open-tasks`. */
export async function fetchMemberOpenTasks(projectId: string, userId: string): Promise<number> {
  const route = client.api.app
    .projects({ id: encodeURIComponent(projectId) })
    .members({ userId: encodeURIComponent(userId) });
  return unwrap(await route['open-tasks'].get()).count;
}

/**
 * The count, or null when it could not be loaded. A failed count must not block the change: the
 * dialog then says the open tasks will be released without a number, and the server still decides.
 */
export async function openTasksOrUnknown(
  projectId: string,
  userId: string,
): Promise<number | null> {
  return fetchMemberOpenTasks(projectId, userId).catch(() => null);
}
