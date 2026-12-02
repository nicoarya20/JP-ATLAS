/** The drawn timeline of loaded tasks: legend, scrolling chart with a sticky title column, "Tanpa tanggal". */
import { Box, Stack, Text } from '@mantine/core';
import type { IsoDate } from '@server/metrics/dates';
import { useMemo } from 'react';
import { FiCalendar } from 'react-icons/fi';
import { GRID_LINE } from '~/components/projects/gantt-style';
import { EmptyState } from '~/components/ui/EmptyState';
import { useLocale } from '~/i18n';
import type { TaskListItem } from '~/lib/tasks-api';
import { useTaskCopy } from '../task-copy';
import { TaskGanttHeader, TaskGanttLegend } from './TaskGanttHeader';
import { TaskGanttRow } from './TaskGanttRow';
import { TaskGanttUnscheduled } from './TaskGanttUnscheduled';
import { layoutTaskGantt } from './task-gantt-layout';

type Props = { tasks: readonly TaskListItem[]; today: IsoDate | null };

export function TaskGanttChart({ tasks, today }: Props) {
  const { TASK_GANTT_COPY: COPY } = useTaskCopy();
  const locale = useLocale();

  const layout = useMemo(
    () =>
      layoutTaskGantt(
        tasks.map((t) => ({ id: t.id, startDate: t.startDate, dueDate: t.dueDate })),
        today,
        locale,
      ),
    [tasks, today, locale],
  );
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const rows = layout.rows.flatMap((row) => {
    const task = byId.get(row.id);
    return task ? [{ task, row }] : [];
  });
  const unscheduled = layout.unscheduled.flatMap((id) => byId.get(id) ?? []);
  return (
    <Stack gap="md">
      {rows.length > 0 ? (
        <>
          <TaskGanttLegend layout={layout} today={today} />
          <Text size="xs" c="dimmed" hiddenFrom="md">
            {COPY.scrollHint}
          </Text>
          {/* Focusable so the keyboard can scroll it; the title column stays put while the dates scroll. */}
          <Box
            role="region"
            aria-label={COPY.regionLabel}
            tabIndex={0}
            bd={GRID_LINE}
            bdrs="md"
            // Mantine has no `overflow` style prop: the dates scroll sideways instead of widening
            // the page (CLAUDE.md mobile §2).
            style={{ overflowX: 'auto' }}
          >
            <Box w="max-content" miw="100%">
              <TaskGanttHeader layout={layout} />
              {rows.map(({ task, row }) => (
                <TaskGanttRow
                  key={task.id}
                  task={task}
                  row={row}
                  ticks={layout.ticks}
                  todayPct={layout.todayPct}
                  timelineRem={layout.timelineRem}
                />
              ))}
            </Box>
          </Box>
        </>
      ) : (
        <EmptyState
          icon={FiCalendar}
          title={COPY.nothingToDraw}
          description={COPY.nothingToDrawHint}
        />
      )}
      <TaskGanttUnscheduled tasks={unscheduled} />
    </Stack>
  );
}
