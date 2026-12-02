/**
 * Gantt view of the task list (`?tampilan=gantt`), on the Tugas page and a project's Tugas tab
 * (`lockedProjectId`, already in `query`). Every task the URL filters let through is one row, a bar
 * from `startDate` to `dueDate` on a week or month scale; tasks without dates are listed below.
 * No pages: the first `TASK_GANTT_LIMIT` matches are drawn, with a note when more match. "Today"
 * comes from the route loader (server clock), never the browser.
 */
import { Alert, Stack } from '@mantine/core';
import { PAGE_LIMIT_MAX } from '@server/pm/limits';
import { FiInfo } from 'react-icons/fi';
import { useTaskPage } from '~/lib/tasks-api';
import type { TaskViewProps } from '~/lib/tasks-view';
import { TaskGanttChart } from './gantt/TaskGanttChart';
import { useServerToday } from './gantt/useServerToday';
import { TaskListSkeleton } from './TaskListSkeleton';
import { TaskLoadError } from './TaskLoadError';
import { useTaskCopy } from './task-copy';

/** Most tasks one timeline draws: the API's page maximum, so one request fills it. */
export const TASK_GANTT_LIMIT = PAGE_LIMIT_MAX;
/** The previous rows stay, dimmed, while a changed filter loads. */
const LOADING_OPACITY = 0.6;

export function TaskGanttView({ query, empty }: TaskViewProps) {
  const { TASK_GANTT_COPY } = useTaskCopy();

  const today = useServerToday();
  const list = useTaskPage({ ...query, limit: TASK_GANTT_LIMIT }, 1);
  const data = list.data;

  if (list.isError && !data) {
    return <TaskLoadError error={list.error} onRetry={() => void list.refetch()} />;
  }
  if (!data) return <TaskListSkeleton />;
  if (data.items.length === 0) return <>{empty}</>;
  return (
    <Stack
      gap="sm"
      aria-busy={list.isPlaceholderData}
      opacity={list.isPlaceholderData ? LOADING_OPACITY : undefined}
    >
      {data.total > data.items.length && (
        <Alert color="atlas" variant="light" icon={<FiInfo size="1.25em" aria-hidden />}>
          {TASK_GANTT_COPY.capped(data.items.length, data.total)}
        </Alert>
      )}
      <TaskGanttChart tasks={data.items} today={today} />
    </Stack>
  );
}
