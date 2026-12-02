/** One task on the timeline: a sticky label cell (title link, `#N`, project, status) and its mark. */
import { Anchor, Box, Group, Stack, Text } from '@mantine/core';
import { useMemo } from 'react';
import { FiClock } from 'react-icons/fi';
import { Link } from 'react-router';
import '~/components/projects/project-click.css';
import {
  filled,
  GRID_LINE,
  GRID_LINE_COLOR,
  LABEL_WIDTH,
  scaledRem,
} from '~/components/projects/gantt-style';
import { formatCalendarDate } from '~/components/ui/DateText';
import { DEFAULT_LOCALE, type Locale, useLocale } from '~/i18n';
import { TASK_STATUS_LABELS, usePmLabels } from '~/lib/pm-labels';
import type { TaskListItem } from '~/lib/tasks-api';
import { taskPath } from '../TaskRow';
import { type TaskCopy, taskCopy, useTaskCopy } from '../task-copy';
import type { TaskGanttRow as RowLayout } from './task-gantt-layout';
import { type TimeTick, tickGridImage } from './task-gantt-scale';
import {
  BAR_HEIGHT_EM,
  BAR_RADIUS_EM,
  barStyle,
  DIAMOND_SIZE_EM,
  diamondStyle,
  isLate,
  ROW_MIN_HEIGHT_REM,
  startStubStyle,
  TODAY_LINE_PX,
} from './task-gantt-style';

type Props = {
  task: TaskListItem;
  row: RowLayout;
  ticks: readonly TimeTick[];
  todayPct: number | null;
  timelineRem: number;
};

type GanttCopy = TaskCopy['TASK_GANTT_COPY'];

/** Dates as words, so the bar's position and length are never the only way to read them. */
export function rowDateText(
  row: RowLayout,
  copy: GanttCopy = taskCopy('id').TASK_GANTT_COPY,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (row.kind === 'due') return copy.dueOnly(formatCalendarDate(row.dueDate, locale));
  if (row.kind === 'start') return copy.startOnly(formatCalendarDate(row.startDate, locale));
  return copy.range(
    formatCalendarDate(row.startDate, locale),
    formatCalendarDate(row.dueDate, locale),
  );
}

/** What a screen reader hears on the mark: title, dates, status and lateness. */
export function rowAriaLabel(
  task: TaskListItem,
  row: RowLayout,
  copy: GanttCopy = taskCopy('id').TASK_GANTT_COPY,
  locale: Locale = DEFAULT_LOCALE,
  status: string = TASK_STATUS_LABELS[task.status].label,
): string {
  const late = isLate(task);
  if (row.kind === 'due')
    return copy.dueLabel(task.title, formatCalendarDate(row.dueDate, locale), status, late);
  if (row.kind === 'start')
    return copy.startLabel(task.title, formatCalendarDate(row.startDate, locale), status);
  const from = formatCalendarDate(row.startDate, locale);
  return copy.barLabel(task.title, from, formatCalendarDate(row.dueDate, locale), status, late);
}

/** Status (icon + words) and, when late, the "Terlambat" tag: colour is never the only cue. */
export function TaskStatusLine({ task }: { task: TaskListItem }) {
  const { TASK_GANTT_COPY: COPY } = useTaskCopy();
  const { taskStatus } = usePmLabels();
  const status = taskStatus[task.status];
  const StatusIcon = status.icon;
  return (
    <Group gap={6} wrap="wrap">
      <Group gap={4} wrap="wrap" c={`${status.color}.8`}>
        <StatusIcon size="1.25em" aria-hidden />
        <Text size="xs" fw={600} inherit>
          {status.label}
        </Text>
      </Group>
      {isLate(task) && (
        <Group gap={4} wrap="wrap" c="danger.8">
          <FiClock size="1.25em" aria-hidden />
          <Text size="xs" fw={700} inherit>
            {COPY.overdue}
          </Text>
        </Group>
      )}
    </Group>
  );
}

function LabelCell({ task, row }: Pick<Props, 'task' | 'row'>) {
  const { LIST_COPY, TASK_GANTT_COPY } = useTaskCopy();
  const locale = useLocale();

  return (
    <Box
      className="mk-gantt-label"
      w={LABEL_WIDTH}
      p="xs"
      flex="0 0 auto"
      miw={0}
      // `bd` sets all four sides; only the right-hand grid line belongs here.
      style={{ borderRight: GRID_LINE }}
    >
      <Stack gap={2} miw={0}>
        <Anchor
          component={Link}
          to={taskPath(task)}
          className="mk-row-link"
          fw={600}
          size="sm"
          truncate
        >
          {task.title}
        </Anchor>
        <Text size="xs" c="dimmed" truncate>
          {`${LIST_COPY.taskNumber(task.number)} · ${task.project.name}`}
        </Text>
        <TaskStatusLine task={task} />
        <Text size="xs" c="dimmed" truncate>
          {rowDateText(row, TASK_GANTT_COPY, locale)}
        </Text>
      </Stack>
    </Box>
  );
}

function Mark({ task, row }: Pick<Props, 'task' | 'row'>) {
  const { TASK_GANTT_COPY } = useTaskCopy();
  const locale = useLocale();
  const { taskStatus } = usePmLabels();
  const label = rowAriaLabel(task, row, TASK_GANTT_COPY, locale, taskStatus[task.status].label);
  const common = {
    component: Link,
    to: taskPath(task),
    // The title link in the label is the keyboard stop; the mark only adds a bigger mouse target.
    tabIndex: -1,
    'aria-label': label,
    title: label,
    'data-gantt-mark': row.kind,
    pos: 'absolute',
    top: '50%',
    left: `${row.leftPct}%`,
  } as const;
  if (row.kind === 'due') {
    return (
      <Box
        {...common}
        w={DIAMOND_SIZE_EM}
        h={DIAMOND_SIZE_EM}
        // A painted coordinate system: Mantine has no prop for `transform` or `z-index`, and the
        // look comes from one style helper so every kind of row stays consistent.
        style={{
          ...diamondStyle(task),
          transform: 'translate(-50%, -50%) rotate(45deg)',
          zIndex: 1,
        }}
      />
    );
  }
  const look = row.kind === 'start' ? startStubStyle(task) : barStyle(task);
  return (
    <Box
      {...common}
      w={`${row.widthPct}%`}
      miw={scaledRem(0.75)}
      h={BAR_HEIGHT_EM}
      bdrs={BAR_RADIUS_EM}
      // As above: no Mantine prop for `transform`/`z-index`; fill and edge come from the helper.
      style={{ ...look, transform: 'translateY(-50%)', zIndex: 1 }}
    />
  );
}

export function TaskGanttRow({ task, row, ticks, todayPct, timelineRem }: Props) {
  // One painted layer for the whole column grid instead of a Box per column per row (PD-01).
  const grid = useMemo(() => tickGridImage(ticks, GRID_LINE_COLOR), [ticks]);
  return (
    <Box
      className="mk-gantt-row"
      display="flex"
      data-task-row={task.id}
      // `bd` sets all four sides; only the bottom grid line belongs here.
      style={{ borderBottom: GRID_LINE }}
    >
      <LabelCell task={task} row={row} />
      <Box
        pos="relative"
        flex={`1 0 ${scaledRem(timelineRem)}`}
        mih={scaledRem(ROW_MIN_HEIGHT_REM)}
      >
        <Box
          aria-hidden
          pos="absolute"
          inset={0}
          // No Mantine prop for `background-image` or `pointer-events` (docs/ui-pola.md §3).
          style={{ backgroundImage: grid, pointerEvents: 'none' }}
        />
        {todayPct !== null && (
          <Box
            aria-hidden
            data-gantt-today
            pos="absolute"
            top={0}
            bottom={0}
            left={`${todayPct}%`}
            // A single dashed edge, so `bd` (all four sides) does not fit; no prop for the rest.
            style={{
              borderLeft: `${TODAY_LINE_PX}px dashed ${filled('danger')}`,
              pointerEvents: 'none',
              zIndex: 2,
            }}
          />
        )}
        <Mark task={task} row={row} />
      </Box>
    </Box>
  );
}
