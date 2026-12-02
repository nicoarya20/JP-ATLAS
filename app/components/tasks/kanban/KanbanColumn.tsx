/**
 * One status column of the Kanban board. It loads its own numbered pages of 20 cards
 * (`useTaskPage` with the column's status), keeps its page number to itself, and loads and fails
 * on its own: a skeleton while it loads, an error with "Coba lagi" when it cannot, so one column
 * never takes the whole board down. A write anywhere invalidates `taskKeys.all`, so the column a
 * task left and the one it joined both reload.
 */
import { Badge, Group, Paper, Stack, Text, ThemeIcon } from '@mantine/core';
import type { TaskStatus } from '@server/pm/enums';
import { useEffect, useId, useRef, useState } from 'react';
import { FiInbox } from 'react-icons/fi';
import { ListPagination, lastPageOf } from '~/components/ui/ListPagination';
import { usePmLabels } from '~/lib/pm-labels';
import { useTaskPage } from '~/lib/tasks-api';
import type { TaskListQuery } from '~/lib/tasks-filters';
import { TaskListSkeleton } from '../TaskListSkeleton';
import { TaskLoadError } from '../TaskLoadError';
import { useTaskCopy } from '../task-copy';
import { KanbanCard } from './KanbanCard';
import { columnQuery, dueIgnoredIn, KANBAN_PAGE_SIZE } from './kanban';

/** What the cards are called in "1–20 dari N tugas". */
const ROW_NOUN = 'tugas';
/** The cards of the previous page stay, dimmed, while the next one loads. */
const LOADING_OPACITY = 0.6;
const SKELETON_ROWS = 3;

/**
 * Column width: most of a phone screen, so the next column peeks in and invites a swipe; a fixed
 * reading width from `sm` up. `rem` follows the user's text size.
 */
const COLUMN_WIDTH = { base: '85%', sm: '18rem' } as const;
// Mantine has no scroll-snap style props; each column is a snap point of the board's scroller.
const SNAP_STYLE = { scrollSnapAlign: 'start' } as const;

type Props = {
  status: TaskStatus;
  /** The board's list query; the column swaps in its own status (`columnQuery`). */
  query: TaskListQuery;
  /** Show the project name on cards (not in a project tab). */
  withProject: boolean;
  /** Reports the column's total once loaded (null while loading or failed), for the board's empty state. */
  onTotal: (status: TaskStatus, total: number | null) => void;
};

export function KanbanColumn({ status, query, withProject, onTotal }: Props) {
  const { KANBAN_COPY } = useTaskCopy();

  const spec = usePmLabels().taskStatus[status];
  const Icon = spec.icon;
  const headingId = useId();
  const top = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const list = useTaskPage(columnQuery(query, status), page);
  const data = list.data;
  const settled = data && !list.isPlaceholderData ? data.total : null;

  useEffect(() => {
    onTotal(status, settled);
  }, [onTotal, status, settled]);

  // A step can empty the last page of this column: go back to the last page that still has cards.
  const last = data ? lastPageOf(data.total, KANBAN_PAGE_SIZE) : page;
  useEffect(() => {
    if (settled !== null && page > last) setPage(last);
  }, [settled, page, last]);

  const goTo = (n: number) => {
    setPage(n);
    top.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  return (
    <Stack
      ref={top}
      component="section"
      aria-labelledby={headingId}
      gap="sm"
      w={COLUMN_WIDTH}
      flex="0 0 auto"
      style={SNAP_STYLE}
      data-kanban-column={status}
    >
      <Group gap="xs" wrap="nowrap" justify="space-between">
        <Group gap="xs" wrap="nowrap" miw={0}>
          <ThemeIcon variant="light" color={spec.color} radius="xl" aria-hidden>
            <Icon size="1.25em" />
          </ThemeIcon>
          <Text component="h2" id={headingId} fw={700} truncate>
            {spec.label}
          </Text>
        </Group>
        {data && (
          <Badge variant="light" color="gray" aria-label={KANBAN_COPY.columnCount(data.total)}>
            {data.total}
          </Badge>
        )}
      </Group>
      {dueIgnoredIn(status, query) && (
        <Text size="xs" c="dimmed">
          {KANBAN_COPY.dueIgnored}
        </Text>
      )}
      {list.isError && !data ? (
        <TaskLoadError
          error={list.error}
          title={KANBAN_COPY.columnLoadFailed(spec.label)}
          retrying={list.isFetching}
          onRetry={() => void list.refetch()}
        />
      ) : !data ? (
        <TaskListSkeleton rows={SKELETON_ROWS} />
      ) : data.items.length === 0 ? (
        <Paper withBorder p="md">
          <Group gap="xs" justify="center" c="dimmed">
            <FiInbox size="1.25em" aria-hidden />
            <Text size="sm">{KANBAN_COPY.columnEmpty}</Text>
          </Group>
        </Paper>
      ) : (
        <Stack
          gap="xs"
          role="list"
          aria-busy={list.isPlaceholderData}
          opacity={list.isPlaceholderData ? LOADING_OPACITY : undefined}
        >
          {data.items.map((task) => (
            <KanbanCard key={task.id} task={task} withProject={withProject} />
          ))}
        </Stack>
      )}
      {data && (
        <ListPagination
          page={page}
          pageSize={KANBAN_PAGE_SIZE}
          total={data.total}
          shown={data.items.length}
          noun={ROW_NOUN}
          onChange={goTo}
          label={KANBAN_COPY.columnPager(spec.label)}
        />
      )}
    </Stack>
  );
}
