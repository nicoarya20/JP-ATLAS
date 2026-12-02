/**
 * One task on the Kanban board: kind and priority, the title (two lines at most), number and
 * project, step progress, due date, who works on it and the one next step. The whole card opens
 * the task through the same covering link as a list row; the step button moves it to the next
 * column (no drag and drop: a status change has rules and sometimes a reason).
 */
import { Anchor, Badge, Box, Group, Paper, Progress, Stack, Text } from '@mantine/core';
import { FiUserX } from 'react-icons/fi';
import { Link } from 'react-router';
import { PriorityBadge } from '~/components/pm/PriorityBadge';
import { DateText } from '~/components/ui/DateText';
import { MemberAvatar } from '~/components/ui/MemberAvatar';
import { useKindName } from '~/lib/task-kind-label';
import { isNextStep, type TaskListItem } from '~/lib/tasks-api';
import { NextStepButton } from '../NextStepButton';
import { TaskRowLink, taskPath } from '../TaskRow';
import { TaskRowMenu } from '../TaskRowMenu';
import { useTaskCopy } from '../task-copy';

/** A long title wraps to this many lines, then ends with an ellipsis, so cards keep a steady height. */
const TITLE_LINES = 2;
const PERCENT_FULL = 100;

const isSettled = (task: TaskListItem) => task.status === 'done' || task.status === 'canceled';

function Steps({ done, total }: TaskListItem['checklist']) {
  const { KANBAN_COPY } = useTaskCopy();

  if (total === 0) return null;
  return (
    <Group gap="xs" wrap="nowrap">
      <Progress
        value={(done / total) * PERCENT_FULL}
        color="ok"
        flex={1}
        aria-label={KANBAN_COPY.stepsLabel(done, total)}
      />
      <Text size="xs" c="dimmed" aria-hidden>
        {KANBAN_COPY.steps(done, total)}
      </Text>
    </Group>
  );
}

function Assignee({ task }: { task: TaskListItem }) {
  const { LIST_COPY } = useTaskCopy();

  if (!task.assignee) {
    return (
      <Group gap="xs" wrap="nowrap" c="dimmed" miw={0}>
        <FiUserX size="1.25em" aria-hidden />
        <Text size="sm" truncate>
          {LIST_COPY.noAssignee}
        </Text>
      </Group>
    );
  }
  return (
    <Group gap="xs" wrap="nowrap" miw={0}>
      <MemberAvatar name={task.assignee.name} size="sm" aria-hidden />
      <Text size="sm" truncate>
        {task.assignee.name}
      </Text>
    </Group>
  );
}

type Props = {
  task: TaskListItem;
  /** Project tab: every card is of that project, so the name is left out. */
  withProject: boolean;
};

export function KanbanCard({ task, withProject }: Props) {
  const { KANBAN_COPY, LIST_COPY } = useTaskCopy();
  const kindName = useKindName();

  return (
    <Paper withBorder p="sm" pos="relative" role="listitem" data-kanban-card>
      <TaskRowLink task={task} />
      <Stack gap="xs">
        <Group gap="xs" wrap="wrap" justify="space-between" align="flex-start">
          <Group gap="xs" wrap="wrap" miw={0}>
            <Badge
              variant="light"
              color="gray"
              tt="none"
              aria-label={KANBAN_COPY.kindLabel(kindName(task.kind))}
            >
              {kindName(task.kind)}
            </Badge>
            <PriorityBadge priority={task.priority} />
          </Group>
          <TaskRowMenu task={task} />
        </Group>
        <Anchor
          component={Link}
          to={taskPath(task)}
          fw={600}
          c="inherit"
          lineClamp={TITLE_LINES}
          pos="relative"
          // Mantine has no `z-index` style prop; 1 lifts the title above the card's cover link.
          style={{ zIndex: 1 }}
        >
          {task.title}
        </Anchor>
        <Text size="xs" c="dimmed" truncate>
          {LIST_COPY.taskNumber(task.number)}
          {withProject && ` · ${task.project.name}`}
        </Text>
        <Steps {...task.checklist} />
        {task.dueDate ? (
          <DateText value={task.dueDate} mode="due" settled={isSettled(task)} />
        ) : (
          <Text size="sm" c="dimmed">
            {LIST_COPY.noDue}
          </Text>
        )}
        <Assignee task={task} />
        {isNextStep(task.primary) && (
          // Mantine has no `z-index` style prop; 1 lifts the button above the card's cover link.
          <Box pos="relative" style={{ zIndex: 1 }}>
            <NextStepButton
              taskRef={String(task.number)}
              primary={task.primary}
              unassigned={!task.assignee}
              fullWidth
            />
          </Box>
        )}
      </Stack>
    </Paper>
  );
}
