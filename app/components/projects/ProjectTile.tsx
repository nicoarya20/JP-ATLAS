/**
 * Desktop grid card, Teamify style: coloured initials mark with the days-left chip, the name, status and
 * priority, "Tugas selesai 02 / 56", a thin progress bar coloured by the project's condition, then the
 * Lead. The whole card is the click area through the stretched name link (phones keep "Buka proyek").
 */
import { Badge, Box, Group, Progress, Stack, Text } from '@mantine/core';
import type { IsoDate } from '@server/metrics/types';
import type { ProjectListItem } from '@server/project/project.dto';
import { FiClock } from 'react-icons/fi';
import { ConditionPill } from '~/components/pm/ConditionPill';
import { LabelBadge } from '~/components/pm/LabelBadge';
import { PriorityBadge } from '~/components/pm/PriorityBadge';
import { StatusBadge } from '~/components/pm/StatusBadge';
import { dueNote } from '~/components/ui/DateText';
import { useLocale, useT } from '~/i18n';
import { LeadCell, ProjectNameLink } from './ProjectCard';
import { markColor, padCount, progressColor, projectInitials } from './project-tile';
import { isReadyToClose, presentedCondition, readyLabel } from './ready-to-close';

/** Mark size in px: the Teamify tile's square initials badge. */
const MARK_SIZE = 40;

type Props = { project: ProjectListItem; today: IsoDate };

function DueChip({ project, today }: Props) {
  const { header: HEADER_COPY } = useT('projects');
  const locale = useLocale();
  const settled = project.status === 'completed' || project.status === 'canceled';
  if (settled) return null;
  const due = project.dueDate ? dueNote(project.dueDate, today, locale) : null;
  return (
    <Badge
      variant="light"
      // A ready-to-close project keeps its date, but its lateness is only the missing Selesai mark.
      color={due?.late && !isReadyToClose(project) ? 'danger' : 'gray'}
      leftSection={<FiClock size="1em" aria-hidden />}
      flex="0 0 auto"
    >
      {due ? due.note : HEADER_COPY.noDue}
    </Badge>
  );
}

function Mark({ project }: { project: ProjectListItem }) {
  const color = markColor(project.id);
  return (
    <Box
      w={MARK_SIZE}
      h={MARK_SIZE}
      bdrs="md"
      bg={`var(--mantine-color-${color}-light)`}
      c={`var(--mantine-color-${color}-light-color)`}
      fw={700}
      aria-hidden
      style={{ display: 'grid', placeItems: 'center', flexShrink: 0 }}
    >
      {projectInitials(project.name)}
    </Box>
  );
}

export function ProjectTile({ project, today }: Props) {
  const { tile: TILE_COPY } = useT('projects');
  const { progress: PROGRESS_COPY } = useT('common');
  const { ready: READY_COPY } = useT('projectParts');
  const READY_LABEL = readyLabel(useLocale());
  const { done, total, percent } = project.progress;
  const ready = isReadyToClose(project);
  const condition = presentedCondition(project);
  return (
    <Stack gap="md" h="100%" justify="space-between">
      <Stack gap="sm" miw={0}>
        {/* nowrap is safe: a fixed 40 px mark and one short chip ("3 hari lagi"). */}
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
          <Mark project={project} />
          <DueChip project={project} today={today} />
        </Group>
        {/* A heading per card (h2 under the page's h1) so screen readers can jump card to card. */}
        <Text component="h2" fz="md" fw={700} lh={1.3} m={0}>
          <ProjectNameLink project={project} />
        </Text>
        <Group gap={6} wrap="wrap">
          <StatusBadge status={project.status} />
          <PriorityBadge priority={project.priority} />
          {/* The bar colour repeats this; the pill keeps the condition readable without colour. */}
          {condition && <ConditionPill condition={condition.level} />}
          {ready && <LabelBadge spec={READY_LABEL} />}
        </Group>
        <Text size="sm" c="dimmed">
          {`${TILE_COPY.tasksDone}: `}
          <Text span fw={700} c="var(--mantine-color-text)" inherit>
            {`${padCount(done)} / ${padCount(total)}`}
          </Text>
        </Text>
        <Stack gap={6}>
          {/* nowrap is safe: two short labels ("Progres", "17%"). */}
          <Group justify="space-between" gap="xs" wrap="nowrap">
            <Text size="xs" c="dimmed">
              {TILE_COPY.progress}
            </Text>
            <Text size="xs" fw={700}>
              {percent === null ? PROGRESS_COPY.noTasks : `${percent}%`}
            </Text>
          </Group>
          <Progress
            value={percent ?? 0}
            size="sm"
            radius="xl"
            color={ready ? 'ok' : progressColor(project)}
            aria-label={`${TILE_COPY.progress} ${percent ?? 0}%`}
          />
          {(ready || condition?.reason) && (
            <Text size="xs" c="dimmed">
              {ready ? READY_COPY.hint : condition?.reason}
            </Text>
          )}
        </Stack>
      </Stack>
      <Box pt="sm" style={{ borderTop: '1px solid var(--jp-line)' }} miw={0}>
        <LeadCell project={project} />
      </Box>
    </Stack>
  );
}
