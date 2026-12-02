/** Grey placeholder rows while a task list loads, so the page keeps its height and shape instead of showing a lone spinner. */
import { Skeleton, Stack } from '@mantine/core';
import { useTaskCopy } from './task-copy';

const ROW_KEYS = ['a', 'b', 'c', 'd'] as const;

type Props = { rows?: number };

export function TaskListSkeleton({ rows = 3 }: Props) {
  const { LIST_COPY } = useTaskCopy();

  return (
    <Stack gap="xs" role="status" aria-busy="true" aria-label={LIST_COPY.loading}>
      {ROW_KEYS.slice(0, rows).map((key) => (
        <Skeleton key={key} height="4.5rem" radius="md" />
      ))}
    </Stack>
  );
}
