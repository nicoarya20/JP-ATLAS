/** Top of the task timeline: the legend above it and the column header row (weeks or months). */
import { Box, Group, Stack, Text } from '@mantine/core';
import type { IsoDate } from '@server/metrics/dates';
import { filled, GRID_LINE, LABEL_WIDTH, scaledRem } from '~/components/projects/gantt-style';
import { formatCalendarDate } from '~/components/ui/DateText';
import { useLocale } from '~/i18n';
import { usePmLabels } from '~/lib/pm-labels';
import { useTaskCopy } from '../task-copy';
import type { TaskGanttLayout } from './task-gantt-layout';
import { BAR_RADIUS_EM, barStyle } from './task-gantt-style';

const SWATCH_WIDTH_EM = '1.5em';
const SWATCH_HEIGHT_EM = '0.9em';
const HEADER_HEIGHT_REM = 2.5;
const TICK_PADDING_EM = '0.5em';
const TODAY_PADDING_EM = '0.4em';

const LEGEND_STATUSES = ['todo', 'in_progress', 'in_review', 'done', 'canceled'] as const;

/** Each status swatch next to its icon and word, plus the shapes, lateness and where today is. */
export function TaskGanttLegend({
  layout,
  today,
}: {
  layout: TaskGanttLayout;
  today: IsoDate | null;
}) {
  const { TASK_GANTT_COPY: COPY } = useTaskCopy();
  const { taskStatus } = usePmLabels();
  const locale = useLocale();

  return (
    <Stack gap={4}>
      <Group gap="md" wrap="wrap" role="group" aria-label={COPY.legendTitle}>
        {LEGEND_STATUSES.map((s) => {
          const { label, icon: Icon } = taskStatus[s];
          return (
            <Group key={s} gap="xs" wrap="wrap">
              <Box
                aria-hidden
                w={SWATCH_WIDTH_EM}
                h={SWATCH_HEIGHT_EM}
                bdrs={BAR_RADIUS_EM}
                // Same helper as the bars, so the legend cannot drift from what is drawn.
                style={barStyle({ status: s, labels: [] })}
              />
              <Icon size="1.25em" aria-hidden />
              <Text size="sm">{label}</Text>
            </Group>
          );
        })}
      </Group>
      <Text size="xs" c="dimmed">
        {`${COPY.shapes} ${COPY.overdueLegend} ${layout.scale === 'week' ? COPY.scaleWeek : COPY.scaleMonth}`}
      </Text>
      {today && (
        <Text size="xs" c="dimmed" data-gantt-today-note>
          {layout.todayPct === null
            ? COPY.todayOut(formatCalendarDate(today, locale))
            : COPY.todayIn(formatCalendarDate(today, locale))}
        </Text>
      )}
    </Stack>
  );
}

export function TaskGanttHeader({ layout }: { layout: TaskGanttLayout }) {
  const { TASK_GANTT_COPY: COPY } = useTaskCopy();

  return (
    <Box display="flex" style={{ borderBottom: GRID_LINE }}>
      <Box
        className="mk-gantt-label"
        w={LABEL_WIDTH}
        p="xs"
        flex="0 0 auto"
        // `bd` sets all four sides, and Mantine has no `cursor` prop: the header cell is not a link.
        style={{ borderRight: GRID_LINE, cursor: 'default' }}
      >
        <Text size="sm" fw={700}>
          {COPY.rowsHeader}
        </Text>
      </Box>
      <Box
        pos="relative"
        flex={`1 0 ${scaledRem(layout.timelineRem)}`}
        mih={scaledRem(HEADER_HEIGHT_REM)}
      >
        {layout.ticks.map((t) => (
          <Text
            key={t.key}
            size="xs"
            fw={600}
            pos="absolute"
            top={0}
            bottom={0}
            left={`${t.leftPct}%`}
            w={`${t.widthPct}%`}
            p={TICK_PADDING_EM}
            // One left grid line; a label stays on one line and is clipped rather than widening
            // its column, and Mantine has no `white-space` or `overflow` prop (docs/ui-pola.md §3).
            style={{ borderLeft: GRID_LINE, whiteSpace: 'nowrap', overflow: 'hidden' }}
          >
            {t.label}
          </Text>
        ))}
        {layout.todayPct !== null && (
          <Text
            size="xs"
            fw={700}
            pos="absolute"
            bottom={0}
            left={`${layout.todayPct}%`}
            py={0}
            px={TODAY_PADDING_EM}
            c={filled('danger')}
            bg="var(--mantine-color-body)"
            // Centred on its line and kept on one line; no Mantine prop for these (docs/ui-pola.md §3).
            style={{ transform: 'translateX(-50%)', whiteSpace: 'nowrap', zIndex: 2 }}
          >
            {COPY.today}
          </Text>
        )}
      </Box>
    </Box>
  );
}
