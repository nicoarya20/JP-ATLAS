// SPIKE(tasks-views): diganti worker V2/V3 sebelum merge ke desktop-ui-revamp
/**
 * Kanban board of the task list (`?tampilan=kanban`, phase 2, worker V2). Props are final
 * (`TaskViewProps` in `~/lib/tasks-view`):
 * - `query`: the URL filters as a list query without `page`; one column per status, each with
 *   `query.status = [status]` and its own numbered pages through
 *   `useTaskPage({ ...query, status: [s] }, n)` and `ListPagination` (20 per page, `TASK_TABLE_PAGE_SIZE`).
 * - `filters`: the parsed URL filters; the status chips are hidden in this view (`statusChipsApply`),
 *   so `filters.status` must not narrow the board.
 * - `viewerId`, `lockedProjectId`: as in `TaskListView` (project tab when set).
 * - `empty`: the empty state to show when no column has a task.
 * Until V2 lands it only says the view is being prepared.
 */
import { FiColumns } from 'react-icons/fi';
import { EmptyState } from '~/components/ui/EmptyState';
import type { TaskViewProps } from '~/lib/tasks-view';

/** Placeholder text until V2 lands; kept per stub so V2 and V3 replace their files independently. */
const VIEW_PENDING_COPY = {
  title: 'Tampilan ini sedang disiapkan',
  description: 'Sementara itu, pakai tampilan Tabel untuk melihat dan mengurus tugas.',
} as const;

export function TaskKanbanView(_props: TaskViewProps) {
  return (
    <EmptyState
      icon={FiColumns}
      title={VIEW_PENDING_COPY.title}
      description={VIEW_PENDING_COPY.description}
    />
  );
}
