/** "Tanpa tanggal": tasks with neither a start nor a due date, as a compact list under the timeline. */
import { Anchor, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { Link } from 'react-router';
import type { TaskListItem } from '~/lib/tasks-api';
import { taskPath } from '../TaskRow';
import { useTaskCopy } from '../task-copy';
import { TaskStatusLine } from './TaskGanttRow';

export function TaskGanttUnscheduled({ tasks }: { tasks: readonly TaskListItem[] }) {
  const { TASK_GANTT_COPY: COPY, LIST_COPY } = useTaskCopy();

  if (tasks.length === 0) return null;
  return (
    <Paper withBorder p="sm" component="section" aria-label={COPY.unscheduledTitle}>
      <Stack gap="xs">
        <Title order={3}>{`${COPY.unscheduledTitle} (${tasks.length})`}</Title>
        <Text size="sm" c="dimmed">
          {COPY.unscheduledHint}
        </Text>
        <Stack
          gap="xs"
          component="ul"
          m={0}
          p={0}
          // Mantine has no `list-style` style prop; `List` would change the markup of the rows.
          style={{ listStyle: 'none' }}
        >
          {tasks.map((t) => (
            <li key={t.id}>
              {/* Truncated, not wrapped: every row keeps the same height on a phone. */}
              <Anchor component={Link} to={taskPath(t)} fw={600} size="sm" truncate display="block">
                {t.title}
              </Anchor>
              <Group gap="xs" wrap="wrap">
                <Text size="xs" c="dimmed">
                  {`${LIST_COPY.taskNumber(t.number)} · ${t.project.name}`}
                </Text>
                <TaskStatusLine task={t} />
              </Group>
            </li>
          ))}
        </Stack>
      </Stack>
    </Paper>
  );
}
