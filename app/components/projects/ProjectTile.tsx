/**
 * Desktop grid card: name, status and priority badges, a tinted progress panel (with the condition of
 * a running project), then Lead and due date in the footer. The whole card is the click area through
 * the stretched name link, so there is no separate "Buka proyek" button here (phones keep it).
 */
import { Box, Group, Stack, Text } from '@mantine/core';
import type { IsoDate } from '@server/metrics/types';
import type { ProjectListItem } from '@server/project/project.dto';
import { ConditionPill } from '~/components/pm/ConditionPill';
import { PriorityBadge } from '~/components/pm/PriorityBadge';
import { ProgressBar } from '~/components/pm/ProgressBar';
import { StatusBadge } from '~/components/pm/StatusBadge';
import { DueCell, LeadCell, ProjectNameLink } from './ProjectCard';
import { HEADER_COPY } from './projects.copy';

type Props = { project: ProjectListItem; today: IsoDate };

export function ProjectTile({ project, today }: Props) {
  const { condition } = project;
  return (
    <Stack gap="md" h="100%" justify="space-between">
      <Stack gap="sm" miw={0}>
        {/* A heading per card (h2 under the page's h1) so screen readers can jump card to card. */}
        <Text component="h2" lh={1.3} m={0}>
          <ProjectNameLink project={project} />
        </Text>
        <Group gap="xs" wrap="wrap">
          <StatusBadge status={project.status} />
          <PriorityBadge priority={project.priority} />
        </Group>
        <Box bg="var(--jp-raised)" p="sm" bdrs="md">
          <Stack gap="xs">
            <ProgressBar done={project.progress.done} total={project.progress.total} />
            {condition && (
              <Group gap="xs" wrap="wrap">
                <ConditionPill condition={condition.level} />
                {condition.reason && (
                  <Text size="xs" c="dimmed">
                    {condition.reason}
                  </Text>
                )}
              </Group>
            )}
          </Stack>
        </Box>
      </Stack>
      <Group justify="space-between" align="center" wrap="nowrap" gap="sm">
        <Box miw={0}>
          <LeadCell project={project} />
        </Box>
        {/* The due date keeps its width; the Lead beside it truncates instead (miw 0). */}
        <Group gap={4} wrap="nowrap" flex="0 0 auto">
          <Text size="sm" c="dimmed">{`${HEADER_COPY.due}:`}</Text>
          <DueCell project={project} today={today} />
        </Group>
      </Group>
    </Stack>
  );
}
