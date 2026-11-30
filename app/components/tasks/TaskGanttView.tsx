// SPIKE(tasks-views): diganti worker V2/V3 sebelum merge ke desktop-ui-revamp
/**
 * Gantt chart of the task list (`?tampilan=gantt`, phase 2, worker V3). Props are final
 * (`TaskViewProps` in `~/lib/tasks-view`):
 * - `query`: the URL filters as a list query without `page` (status chips apply here); bars run
 *   from `TaskListItem.startDate` to `dueDate`, both `YYYY-MM-DD` or null.
 * - `filters`: the parsed URL filters.
 * - `viewerId`, `lockedProjectId`: as in `TaskListView` (project tab when set).
 * - `empty`: the empty state to show when no task matches.
 * Until V3 lands it only says the view is being prepared.
 */
import { FiBarChart2 } from 'react-icons/fi';
import { EmptyState } from '~/components/ui/EmptyState';
import type { TaskViewProps } from '~/lib/tasks-view';

/** Placeholder text until V3 lands; kept per stub so V2 and V3 replace their files independently. */
const VIEW_PENDING_COPY = {
  title: 'Tampilan ini sedang disiapkan',
  description: 'Sementara itu, pakai tampilan Tabel untuk melihat dan mengurus tugas.',
} as const;

export function TaskGanttView(_props: TaskViewProps) {
  return (
    <EmptyState
      icon={FiBarChart2}
      title={VIEW_PENDING_COPY.title}
      description={VIEW_PENDING_COPY.description}
    />
  );
}
