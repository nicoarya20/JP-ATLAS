/** Gantt view: every project with dates as a bar on one shared month timeline; the rest listed below. */
import { Anchor, Box, Paper, Stack, Text, Title } from '@mantine/core';
import type { ProjectListItem } from '@server/project/project.dto';
import { useMemo } from 'react';
import { FiCalendar } from 'react-icons/fi';
import { Link } from 'react-router';
import { formatCalendarDate } from '~/components/ui/DateText';
import { EmptyState } from '~/components/ui/EmptyState';
import { useLocale, useT } from '~/i18n';
import { GanttHeader, GanttLegend } from './GanttHeader';
import { GanttPlanLegend } from './GanttPlanLegend';
import { GanttRow } from './GanttRow';
import { layoutGantt } from './gantt-layout';
import { ganttPlanOf } from './gantt-plan';
import { GRID_LINE } from './gantt-style';
import { projectHref } from './ProjectCard';
import { ProjectMore, type ProjectViewProps } from './ProjectMore';

function Unscheduled({ projects }: { projects: ProjectListItem[] }) {
  const locale = useLocale();
  const { gantt: GANTT_COPY } = useT('projects');
  if (projects.length === 0) return null;
  return (
    <Paper withBorder p="sm">
      <Stack gap="xs">
        {/* The handoff defines three heading sizes and no h5; a card title is a section (20 px). */}
        <Title order={3}>{GANTT_COPY.unscheduledTitle}</Title>
        <Text size="sm" c="dimmed">
          {GANTT_COPY.unscheduledHint}
        </Text>
        <Stack
          gap="xs"
          component="ul"
          m={0}
          p={0}
          // Mantine has no `list-style` style prop; `List` would change the markup of the rows.
          style={{ listStyle: 'none' }}
        >
          {projects.map((p) => (
            <li key={p.id}>
              {/* Truncated, not wrapped: every row in the list keeps the same height (K-5). */}
              <Anchor component={Link} to={projectHref(p.id)} fw={600} truncate>
                {p.name}
              </Anchor>
              {p.startDate && (
                <Text size="xs" c="dimmed">
                  {GANTT_COPY.onlyStart(formatCalendarDate(p.startDate, locale))}
                </Text>
              )}
            </li>
          ))}
        </Stack>
      </Stack>
    </Paper>
  );
}

/** Each item's `plan` is there only when the list was asked for it (`rencana=1`); without it the bars are plain. */
export function ProjectGantt({
  items,
  total,
  today,
  empty,
  hasMore,
  loadingMore,
  onMore,
}: ProjectViewProps) {
  const { gantt: GANTT_COPY, list: LIST_COPY } = useT('projects');
  const layout = useMemo(
    () =>
      layoutGantt(
        items.map((p) => ({
          id: p.id,
          startDate: p.startDate,
          dueDate: p.dueDate,
          ...ganttPlanOf(p.plan),
        })),
        today,
      ),
    [items, today],
  );
  if (items.length === 0) return <>{empty}</>;
  const byId = new Map(items.map((p) => [p.id, p]));
  const rows = layout.rows.flatMap((row) => {
    const project = byId.get(row.id);
    return project ? [{ project, row }] : [];
  });
  const unscheduled = layout.unscheduled.flatMap((id) => byId.get(id) ?? []);
  return (
    <Stack gap="md">
      {rows.length > 0 ? (
        <>
          <GanttLegend layout={layout} today={today} />
          <GanttPlanLegend layout={layout} />
          <Text size="xs" c="dimmed" hiddenFrom="md">
            {GANTT_COPY.scrollHint}
          </Text>
          {/* Focusable so the keyboard can scroll it; the label column stays put while the months scroll. */}
          <Box
            role="region"
            aria-label={LIST_COPY.ganttLabel}
            tabIndex={0}
            bd={GRID_LINE}
            bdrs="md"
            // Mantine has no `overflow` style prop: the months scroll sideways rather than
            // widening the page (CLAUDE.md mobile §2).
            style={{ overflowX: 'auto' }}
          >
            <Box w="max-content" miw="100%">
              <GanttHeader layout={layout} />
              {rows.map(({ project, row }) => (
                <GanttRow
                  key={project.id}
                  project={project}
                  row={row}
                  months={layout.months}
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
          title={GANTT_COPY.nothingToDraw}
          description={GANTT_COPY.nothingToDrawHint}
        />
      )}
      <Unscheduled projects={unscheduled} />
      <ProjectMore
        shown={items.length}
        total={total}
        hasMore={hasMore}
        loadingMore={loadingMore}
        onMore={onMore}
      />
    </Stack>
  );
}
