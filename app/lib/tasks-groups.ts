/**
 * First pages of the "Tugas saya" schedule groups, batched (TD-03). Each group keeps its own
 * infinite query (own rows, own "Tampilkan lebih banyak"), but the first pages that are asked for
 * in the same tick — on mount, after a filter change, after `invalidateQueries(taskKeys.all)` —
 * leave as one `GET /tasks/groups` instead of one request per group. Later pages still follow
 * `nextCursor` through `GET /tasks`, one per click.
 */
import type { ScheduleGroup } from '@server/metrics/schedule';
import { useInfiniteQuery } from '@tanstack/react-query';
import { client } from './eden';
import { fetchTasks, type TaskPage, taskKeys, unwrapTask } from './tasks-api';
import type { TaskListQuery } from './tasks-filters';

/** Base query without `due`: the groups of one batch share everything else. */
export type GroupBaseQuery = Omit<TaskListQuery, 'due'>;
/** One `GET /tasks/groups` call: the first page of each group asked for, and the list `caps`. */
export type GroupsTransport = (
  query: GroupBaseQuery,
  groups: ScheduleGroup[],
) => Promise<Partial<Record<ScheduleGroup, TaskPage>>>;

const fetchGroups: GroupsTransport = async (query, groups) => {
  const res = unwrapTask(await client.api.app.tasks.groups.get({ query: { ...query, groups } }));
  const out: Partial<Record<ScheduleGroup, TaskPage>> = {};
  for (const g of groups) {
    const page = res.pages[g];
    if (page) out[g] = { ...page, caps: res.caps };
  }
  return out;
};

type Waiting = {
  group: ScheduleGroup;
  resolve: (page: TaskPage) => void;
  reject: (err: unknown) => void;
};

/** Collects first-page asks per base query and sends each set once the current tick is over. */
export function createGroupBatcher(transport: GroupsTransport = fetchGroups) {
  const pending = new Map<string, { query: GroupBaseQuery; waiting: Waiting[] }>();
  const flush = async (key: string) => {
    const batch = pending.get(key);
    pending.delete(key);
    if (!batch) return;
    const groups = [...new Set(batch.waiting.map((w) => w.group))];
    try {
      const pages = await transport(batch.query, groups);
      for (const w of batch.waiting) {
        const page = pages[w.group];
        if (page) w.resolve(page);
        else w.reject(new Error(`Group ${w.group} is missing from GET /tasks/groups`));
      }
    } catch (err) {
      // Every group of the batch reports the same failure, each with its own "Coba lagi".
      for (const w of batch.waiting) w.reject(err);
    }
  };
  return (query: GroupBaseQuery, group: ScheduleGroup): Promise<TaskPage> =>
    new Promise<TaskPage>((resolve, reject) => {
      const key = JSON.stringify(query);
      const batch = pending.get(key);
      if (batch) {
        batch.waiting.push({ group, resolve, reject });
        return;
      }
      pending.set(key, { query, waiting: [{ group, resolve, reject }] });
      // A macrotask, not a microtask: sibling sections subscribe in the same commit, and
      // react-query starts refetches of an invalidation in one synchronous loop.
      setTimeout(() => void flush(key), 0);
    });
}

const firstPageOf = createGroupBatcher();

/** Infinite-query options of one group: first page batched, next pages by cursor. */
export function groupListOptions(
  query: GroupBaseQuery,
  group: ScheduleGroup,
  firstPage: ReturnType<typeof createGroupBatcher> = firstPageOf,
) {
  const full: TaskListQuery = { ...query, due: group };
  return {
    queryKey: taskKeys.list(full),
    queryFn: ({ pageParam }: { pageParam: string | undefined }) =>
      pageParam ? fetchTasks(full, pageParam) : firstPage(query, group),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: TaskPage) => last.nextCursor ?? undefined,
  };
}

/** Keyset pages of one schedule group of "Tugas saya". */
export function useTaskGroup(query: GroupBaseQuery, group: ScheduleGroup) {
  return useInfiniteQuery(groupListOptions(query, group));
}
