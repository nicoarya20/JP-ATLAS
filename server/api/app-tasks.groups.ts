/**
 * `GET /api/app/tasks/groups` (TD-03): the first page of every "Tugas saya" schedule group the
 * client asks for, in one request. The grouped view used to send one request per group on every
 * mount, filter change and refresh, which a household behind one IP could turn into 429s; the web
 * client now batches those first pages into this route. Each group is the same `listTasks` call
 * as `GET /tasks?due=<group>`, so the rows and `nextCursor` are identical; later pages still go
 * through `GET /tasks` with the cursor.
 */
import { Elysia } from 'elysia';
import { tServer } from '../i18n/translate';
import type { ScheduleGroup } from '../metrics/schedule';
import { fail } from '../pm/respond';
import { toPrincipal } from '../project/membership.query';
import { requestClock } from '../task/task.clock';
import type { TaskListItem } from '../task/task.dto';
import { listTasks } from '../task/task.query';
import { appContext } from './app-context';
import { asList, GroupsQuery } from './app-tasks.schema';

type GroupPage = { items: TaskListItem[]; nextCursor: string | null };

export const taskGroupsApi = new Elysia().use(appContext).get(
  '/groups',
  async ({ actor, query, status, getLocale }) => {
    const scope = query.scope ?? 'mine';
    if (scope === 'project' && !query.projectId) {
      const t = tServer(await getLocale(), 'tasks');
      return fail(status, 'VALIDATION', { error: t.api.pickProject });
    }
    const principal = toPrincipal(actor);
    const clock = requestClock();
    const groups = [...new Set(asList(query.groups) ?? [])];
    const base = {
      scope,
      projectId: query.projectId,
      status: asList(query.status),
      assigneeId: query.assigneeId,
      priority: asList(query.priority),
      q: query.q?.trim() || undefined,
      sort: query.sort,
      limit: query.limit,
    };
    const results = await Promise.all(
      groups.map((due) => listTasks(principal, { ...base, due }, clock)),
    );
    const pages: Partial<Record<ScheduleGroup, GroupPage>> = {};
    results.forEach((r, i) => {
      const group = groups[i];
      // No cursor is sent, so BAD_CURSOR cannot happen; a refusal leaves the group out.
      if (r.ok && group) pages[group] = { items: r.items, nextCursor: r.nextCursor };
    });
    // `caps.createTask` does not depend on the group: any answer carries the same one.
    const first = results.find((r) => r.ok);
    return { pages, caps: first?.ok ? first.caps : {} };
  },
  { query: GroupsQuery },
);
