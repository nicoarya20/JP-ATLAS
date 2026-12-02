/**
 * The task list shared by the Tugas page (S2-10) and the Tugas tab of a project (S2-14). `?tampilan=`
 * picks Tabel (default), Kanban or Gantt. In Tabel, "Tugas saya" with open tasks shows schedule
 * groups; every other list is a table of at most five columns from `sm` up (K15), cards below it,
 * in numbered pages of `TASK_TABLE_PAGE_SIZE` (`?hal=`). `lockedProjectId` pins the list to one project.
 */
import { Stack } from '@mantine/core';
import { type ReactNode, useEffect, useRef } from 'react';
import { ListPagination, lastPageOf } from '~/components/ui/ListPagination';
import {
  type TaskCounts,
  type TaskNumberedPage,
  type TaskPage,
  useTaskCounts,
  useTaskPage,
} from '~/lib/tasks-api';
import {
  hasTaskFilters,
  isGroupedView,
  parseTaskFilters,
  TASK_FILTER_PARAMS,
  type TaskFilters,
  type TaskListQuery,
  toTaskQuery,
} from '~/lib/tasks-filters';
import { useUrlFilters } from '~/lib/use-url-filters';
import { TaskEmpty, type TaskEmptyVariant } from './TaskEmpty';
import { TaskGanttView } from './TaskGanttView';
import { TaskGroupList } from './TaskGroupList';
import { TaskKanbanView } from './TaskKanbanView';
import { TaskListSkeleton } from './TaskListSkeleton';
import { TaskLoadError } from './TaskLoadError';
import { TaskTable } from './TaskTable';
import { useTaskCopy } from './task-copy';

/** The rows of the previous page stay, dimmed, while the next one loads. */
const LOADING_OPACITY = 0.6;

/** What the route loader already read (SSR), so the first paint needs no fetch. */
export type TaskListSeed = {
  /** The query the loader ran; the seed only applies while the list shows that same query. */
  query: TaskListQuery;
  /** First page of the list (numbered in the Tabel view, with `total`); null in the grouped view. */
  first: TaskPage | null;
  /** "Tugas saya" counts; null outside the grouped view. */
  counts: TaskCounts | null;
  loadedAt: number;
};

type Props = {
  filters: TaskFilters;
  /** The signed-in user, for `orang=saya`. */
  viewerId: string;
  /** Project tab: only this project's tasks, whatever the URL says. */
  lockedProjectId?: string;
  onResetFilters: () => void;
  /** Task form link when the server allows creating (`caps.createTask`); null hides the button. */
  createTo?: string | null;
  seed?: TaskListSeed;
};

export function TaskListView({
  filters,
  viewerId,
  lockedProjectId,
  onResetFilters,
  createTo,
  seed,
}: Props) {
  const scope = { lockedProjectId };
  const query = toTaskQuery(filters, { viewerId, lockedProjectId });
  const grouped = isGroupedView(filters, scope);
  const filtered = hasTaskFilters(filters, scope);
  const seeded = seed && JSON.stringify(seed.query) === JSON.stringify(query) ? seed : undefined;
  const counts = useTaskCounts({
    enabled: grouped,
    initialData: seeded?.counts ?? undefined,
    initialDataUpdatedAt: seeded?.loadedAt,
  });

  const variant: TaskEmptyVariant = lockedProjectId
    ? 'project'
    : filters.lingkup === 'saya'
      ? 'mine'
      : 'all';
  const empty = (
    <TaskEmpty
      variant={variant}
      filtered={filtered}
      onResetFilters={onResetFilters}
      createTo={createTo}
    />
  );

  if (grouped) {
    if (counts.isError)
      return <TaskLoadError error={counts.error} onRetry={() => void counts.refetch()} />;
    if (!counts.data) return <TaskListSkeleton />;
    return (
      <TaskGroupList
        key={JSON.stringify(query)}
        query={query}
        counts={counts.data.mine}
        filtered={filtered}
        empty={empty}
      />
    );
  }

  const viewProps = { query, filters, viewerId, lockedProjectId, empty };
  if (filters.tampilan === 'kanban') return <TaskKanbanView {...viewProps} />;
  if (filters.tampilan === 'gantt') return <TaskGanttView {...viewProps} />;
  return (
    <TaskTablePages
      query={query}
      seed={seeded}
      withKind={lockedProjectId !== undefined}
      empty={empty}
    />
  );
}

type TablePagesProps = {
  /** Carries `page` (from `?hal=`) and `limit` = `TASK_TABLE_PAGE_SIZE`, see `toTaskQuery`. */
  query: TaskListQuery;
  seed?: TaskListSeed;
  withKind: boolean;
  empty: ReactNode;
};

/** The flat table, one numbered page at a time; the pager shows only when more tasks match than fit. */
function TaskTablePages({ query, seed, withKind, empty }: TablePagesProps) {
  const { LIST_COPY } = useTaskCopy();
  const { setFilters } = useUrlFilters(parseTaskFilters);
  const top = useRef<HTMLDivElement>(null);
  const page = query.page ?? 1;
  const first = seed?.first;
  const list = useTaskPage(query, page, {
    initialData: first?.total !== undefined ? (first as TaskNumberedPage) : undefined,
    initialDataUpdatedAt: seed?.loadedAt,
  });
  const data = list.data;
  const goTo = (n: number) => {
    setFilters({ [TASK_FILTER_PARAMS.page]: n === 1 ? null : n });
    top.current?.scrollIntoView?.({ block: 'start' });
  };
  // A link kept after tasks were finished or deleted may point past the end: go to the last page.
  const last = data ? lastPageOf(data.total, query.limit) : page;
  const pastEnd = Boolean(data && !list.isPlaceholderData && data.total > 0 && page > last);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `goTo` changes every render; `pastEnd` and `last` decide.
  useEffect(() => {
    if (pastEnd) goTo(last);
  }, [pastEnd, last]);

  if (list.isError && !data) {
    return <TaskLoadError error={list.error} onRetry={() => void list.refetch()} />;
  }
  if (!data) return <TaskListSkeleton />;
  return (
    <Stack
      ref={top}
      gap="sm"
      aria-busy={list.isPlaceholderData}
      opacity={list.isPlaceholderData ? LOADING_OPACITY : undefined}
    >
      <TaskTable rows={data.items} withKind={withKind} empty={empty} />
      <ListPagination
        page={page}
        pageSize={query.limit}
        total={data.total}
        shown={data.items.length}
        noun={LIST_COPY.rowNoun}
        onChange={goTo}
      />
    </Stack>
  );
}
