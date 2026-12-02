/**
 * The facts of one task (P3 §2 Tugas ⑧, audit D-01..D-03): project, phase, who works on it, start
 * and due date, kind and who created it, stacked label-over-value in a side panel. Phase and start
 * appear only when set. Review, tags and blocking are S4-S5 and do not appear here.
 */
import { Anchor, Box, Paper, Stack, Text } from '@mantine/core';
import type { IsoDate } from '@server/metrics/types';
import type { TaskDetail } from '@server/task/task.dto';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { WRAP_ANYWHERE } from '~/components/pm/text-wrap';
import { DateText } from '~/components/ui/DateText';
import { useKindName } from '~/lib/task-kind-label';
import { useTaskCopy } from './task-copy';

export type TaskFactsData = Pick<
  TaskDetail,
  'status' | 'dueDate' | 'startDate' | 'assignee' | 'creator' | 'project' | 'phase' | 'kind'
>;

/** One fact as a term and its value, so a screen reader reads "Tenggat: 5 Okt 2026". */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack gap={2} miw={0}>
      <Text component="dt" size="sm" c="dimmed">
        {label}
      </Text>
      <Box component="dd" m={0} miw={0} style={WRAP_ANYWHERE}>
        {children}
      </Box>
    </Stack>
  );
}

const projectPath = (id: string) => `/app/projects/${encodeURIComponent(id)}`;

type Props = { task: TaskFactsData; today: IsoDate };

export function TaskFactsPanel({ task, today }: Props) {
  const { DETAIL_COPY } = useTaskCopy();
  const kindName = useKindName();

  const settled = task.status === 'done' || task.status === 'canceled';
  return (
    <Paper
      component="aside"
      aria-label={DETAIL_COPY.factsLabel}
      withBorder
      p={{ base: 'sm', md: 'md' }}
    >
      <Stack component="dl" gap="sm" m={0}>
        <Fact label={DETAIL_COPY.project}>
          <Anchor component={Link} to={projectPath(task.project.id)} size="sm" fw={500}>
            {task.project.name}
          </Anchor>
        </Fact>
        {task.phase && (
          <Fact label={DETAIL_COPY.phase}>
            <Anchor component={Link} to={`${projectPath(task.project.id)}/phases`} size="sm">
              {task.phase.name}
            </Anchor>
          </Fact>
        )}
        <Fact label={DETAIL_COPY.assignee}>
          <Text size="sm" fw={500}>
            {task.assignee?.name ?? DETAIL_COPY.noAssignee}
          </Text>
        </Fact>
        {task.startDate && (
          <Fact label={DETAIL_COPY.start}>
            <DateText value={task.startDate} mode="date" />
          </Fact>
        )}
        <Fact label={DETAIL_COPY.due}>
          {task.dueDate ? (
            <DateText value={task.dueDate} mode="due" today={today} settled={settled} />
          ) : (
            <Text size="sm">{DETAIL_COPY.noDue}</Text>
          )}
        </Fact>
        <Fact label={DETAIL_COPY.kind}>
          <Text size="sm">{kindName(task.kind)}</Text>
        </Fact>
        <Fact label={DETAIL_COPY.creator}>
          <Text size="sm" c={task.creator ? undefined : 'dimmed'}>
            {task.creator?.name ?? DETAIL_COPY.deletedUser}
          </Text>
        </Fact>
      </Stack>
    </Paper>
  );
}
