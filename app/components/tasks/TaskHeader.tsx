/**
 * Task detail header (P3 §2 Tugas ⑧⑨): #number, title, status, priority and the Terlambat/Mandek/
 * Dibuka lagi labels, then the step buttons and notes. The facts (project, who, dates, kind, creator)
 * sit in `TaskFactsPanel`. Proof, blocking ("Tertahan"), review and tags are S4-S5 and do not appear here.
 */
import { Group, Stack, Text, Title } from '@mantine/core';
import type { TaskLabel } from '@server/metrics/types';
import type { TaskDetail } from '@server/task/task.dto';
import { PriorityBadge } from '~/components/pm/PriorityBadge';
import { StatusBadge } from '~/components/pm/StatusBadge';
import { TaskLabelChip } from '~/components/pm/TaskLabelChip';
import { WRAP_ANYWHERE } from '~/components/pm/text-wrap';
import { TASK_LABEL_PRIORITY } from '~/lib/pm-labels';
import { NextStepBar } from './NextStepBar';
import { TaskMenu } from './TaskMenu';
import { TaskStatusBanner } from './TaskStatusBanner';

/** Labels S2 shows; "Tertahan" and "Menunggu diperiksa saya" wait for S4 even if the API sends them. */
const HEADER_LABELS: readonly TaskLabel[] = ['overdue', 'stale', 'reopened'];

export type TaskHeaderData = Pick<
  TaskDetail,
  'number' | 'title' | 'status' | 'priority' | 'project' | 'labels' | 'cancel' | 'primary' | 'can'
>;

/** The labels to show, most urgent first. */
export function headerLabels(labels: readonly TaskLabel[]): TaskLabel[] {
  return TASK_LABEL_PRIORITY.filter((l) => HEADER_LABELS.includes(l) && labels.includes(l));
}

type Props = { task: TaskHeaderData; afterDelete?: () => void };

export function TaskHeader({ task, afterDelete }: Props) {
  return (
    <Stack gap="sm">
      {/* nowrap is safe: the only button is one 44px icon and the title itself wraps. */}
      <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
        <Stack gap={4} miw={0}>
          <Text size="sm" c="dimmed">{`#${task.number}`}</Text>
          {/* The page title of a detail page: 32 px like every PageHeader page (K-1), and it
              wraps in full rather than being truncated (K-5). */}
          <Title order={1} style={WRAP_ANYWHERE}>
            {task.title}
          </Title>
        </Stack>
        <TaskMenu task={task} afterDelete={afterDelete} />
      </Group>

      <Group gap="xs" wrap="wrap">
        <StatusBadge status={task.status} />
        <PriorityBadge priority={task.priority} />
        {headerLabels(task.labels).map((l) => (
          <TaskLabelChip key={l} label={l} />
        ))}
      </Group>

      <NextStepBar task={task} />
      <TaskStatusBanner task={task} />
    </Stack>
  );
}
