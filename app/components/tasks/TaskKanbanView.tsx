/**
 * Kanban board of the task list (`?tampilan=kanban`): one column per status (Belum dikerjakan,
 * Sedang dikerjakan, Selesai, Dibatalkan; Menunggu diperiksa joins when the review flow is on),
 * side by side in a horizontal scroller that snaps per column on a phone. Each column loads its own
 * numbered pages (`KanbanColumn`); a filter change remounts the board, so every column starts at
 * page 1 again. Tasks move with each card's next-step button, not by dragging. `filters.status` is
 * not used here (the status chips are hidden in this view, `statusChipsApply`).
 */
import { Box, Group } from '@mantine/core';
import type { TaskStatus } from '@server/pm/enums';
import { useCallback, useState } from 'react';
import type { TaskViewProps } from '~/lib/tasks-view';
import { KanbanColumn } from './kanban/KanbanColumn';
import { kanbanStatuses } from './kanban/kanban';
import { useTaskCopy } from './task-copy';

// Mantine has no scroll-snap or overscroll style props: the board scrolls sideways one column at a time.
const SCROLLER_STYLE = { scrollSnapType: 'x proximity', overscrollBehaviorX: 'contain' } as const;

export function TaskKanbanView(props: TaskViewProps) {
  return <KanbanBoard key={JSON.stringify(props.query)} {...props} />;
}

function KanbanBoard({ query, lockedProjectId, empty }: TaskViewProps) {
  const { KANBAN_COPY } = useTaskCopy();

  const statuses = kanbanStatuses();
  const [totals, setTotals] = useState<Partial<Record<TaskStatus, number | null>>>({});
  const onTotal = useCallback((status: TaskStatus, total: number | null) => {
    setTotals((prev) => (prev[status] === total ? prev : { ...prev, [status]: total }));
  }, []);
  // The board's own empty state (first use, or "Hapus saringan") once every column has loaded empty.
  // The columns stay mounted underneath, so a task created later brings the board back.
  const boardEmpty = statuses.every((s) => totals[s] === 0);

  return (
    <>
      {boardEmpty && empty}
      <Box
        role="region"
        aria-label={KANBAN_COPY.boardLabel}
        display={boardEmpty ? 'none' : undefined}
        style={{ overflowX: 'auto', ...SCROLLER_STYLE }}
        pb="xs"
      >
        <Group align="flex-start" wrap="nowrap" gap="md">
          {statuses.map((status) => (
            <KanbanColumn
              key={status}
              status={status}
              query={query}
              withProject={lockedProjectId === undefined}
              onTotal={onTotal}
            />
          ))}
        </Group>
      </Box>
    </>
  );
}
