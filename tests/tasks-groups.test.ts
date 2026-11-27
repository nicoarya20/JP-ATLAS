/**
 * "Tugas saya" request budget (TD-03): the six schedule groups used to cost six requests on every
 * mount, filter change and refresh, which a household behind one IP could turn into 429s. Their
 * first pages now leave as one `GET /tasks/groups`, proven here through react-query itself.
 */
import { describe, expect, it } from 'bun:test';
import { SCHEDULE_GROUPS, type ScheduleGroup } from '@server/metrics/schedule';
import { QueryClient } from '@tanstack/react-query';
import type { TaskPage } from '../app/lib/tasks-api';
import { taskKeys } from '../app/lib/tasks-api';
import type { TaskListQuery } from '../app/lib/tasks-filters';
import {
  createGroupBatcher,
  type GroupBaseQuery,
  type GroupsTransport,
  groupListOptions,
} from '../app/lib/tasks-groups';

const QUERY: GroupBaseQuery = { scope: 'mine', status: ['todo'], sort: 'due', limit: 20 }; // test-only
const page = (g: string): TaskPage => ({ items: [], nextCursor: `${g}-next`, caps: {} });

function counting() {
  const calls: { query: GroupBaseQuery; groups: ScheduleGroup[] }[] = [];
  const transport: GroupsTransport = async (query, groups) => {
    calls.push({ query, groups });
    return Object.fromEntries(groups.map((g) => [g, page(g)]));
  };
  return { calls, batcher: createGroupBatcher(transport) };
}

const loadAll = (qc: QueryClient, batcher: ReturnType<typeof createGroupBatcher>) =>
  Promise.all(
    SCHEDULE_GROUPS.map((g) => qc.fetchInfiniteQuery(groupListOptions(QUERY, g, batcher))),
  );

describe('grouped first pages', () => {
  it('loads all six groups with one request, each with its own page', async () => {
    const { calls, batcher } = counting();
    const qc = new QueryClient();
    const pages = await loadAll(qc, batcher);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.groups).toEqual([...SCHEDULE_GROUPS]);
    expect(pages.map((p) => p.pages[0]?.nextCursor)).toEqual(
      SCHEDULE_GROUPS.map((g) => `${g}-next`),
    );
  });

  it('refreshes every group after a write with one more request, not six', async () => {
    const { calls, batcher } = counting();
    const qc = new QueryClient();
    await loadAll(qc, batcher);
    await qc.refetchQueries({ queryKey: taskKeys.all });
    expect(calls).toHaveLength(2);
  });

  it('keeps one cache entry per group, the same key as GET /tasks?due=<group>', async () => {
    const { batcher } = counting();
    const qc = new QueryClient();
    await loadAll(qc, batcher);
    const key = taskKeys.list({ ...QUERY, due: 'today' } as TaskListQuery);
    expect(qc.getQueryData(key)).toBeDefined();
  });

  it('sends a different filter set as its own request', async () => {
    const { calls, batcher } = counting();
    await Promise.all([batcher(QUERY, 'today'), batcher({ ...QUERY, q: 'cat' }, 'today')]);
    expect(calls).toHaveLength(2);
  });

  it('fails every group of the batch when the request fails, so each can retry', async () => {
    const batcher = createGroupBatcher(async () => {
      throw new Error('429');
    });
    const results = await Promise.allSettled([batcher(QUERY, 'today'), batcher(QUERY, 'later')]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
  });

  it('rejects a group the answer left out instead of hanging', async () => {
    const batcher = createGroupBatcher(async () => ({ today: page('today') }));
    const results = await Promise.allSettled([batcher(QUERY, 'today'), batcher(QUERY, 'later')]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
  });
});
