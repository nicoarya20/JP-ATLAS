/**
 * Grid view: from `sm` up the desktop tiles (two, then three columns); phones keep the stacked card
 * with its "Buka proyek" button. Either way the whole card is clickable through the name link.
 */
import { Paper, SimpleGrid, Stack } from '@mantine/core';
import { useT } from '~/i18n';
import { CLICK_CARD, ProjectCard } from './ProjectCard';
import { ProjectMore, type ProjectViewProps } from './ProjectMore';
import { ProjectTile } from './ProjectTile';

export function ProjectGrid({
  items,
  total,
  today,
  empty,
  hasMore,
  loadingMore,
  onMore,
}: ProjectViewProps) {
  const { list: LIST_COPY } = useT('projects');
  if (items.length === 0) return <>{empty}</>;
  return (
    <Stack gap="md">
      <SimpleGrid
        visibleFrom="sm"
        cols={{ base: 1, sm: 2, lg: 3 }}
        spacing="md"
        role="list"
        aria-label={LIST_COPY.gridLabel}
      >
        {items.map((p) => (
          <Paper key={p.id} p="md" role="listitem" className={CLICK_CARD}>
            <ProjectTile project={p} today={today} />
          </Paper>
        ))}
      </SimpleGrid>
      <Stack hiddenFrom="sm" gap="sm" role="list" aria-label={LIST_COPY.gridLabel}>
        {items.map((p) => (
          <Paper key={p.id} withBorder p="sm" role="listitem" className={CLICK_CARD}>
            <ProjectCard project={p} today={today} />
          </Paper>
        ))}
      </Stack>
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
