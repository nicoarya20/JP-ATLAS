import { Group, Paper, SimpleGrid, Text } from '@mantine/core';
import type { HomeCounters as Counters, Widget } from '@server/home/home.dto';
import type { NamespaceMessages } from '~/i18n';
import { useT } from '~/i18n';
import { type Retry, WidgetError } from './HomeSection';

const TILES = ['unassigned', 'inProgress', 'completed'] as const;

/** Why the tiles are not shown: the viewer manages no project, or belongs to none. */
const reasonFor = (c: Counters, t: NamespaceMessages<'home'>) =>
  c.memberProjects === 0 ? t.counters.noProject : t.counters.notManager;

/** Three number tiles over the projects the viewer manages; without any, one sentence says why. */
export function HomeCounters({ widget, retry }: { widget: Widget<Counters>; retry: Retry }) {
  const t = useT('home');
  if (!widget.ok) {
    return (
      <Paper withBorder p="md">
        <WidgetError {...retry} />
      </Paper>
    );
  }
  if (widget.data.managedProjects === 0) {
    return (
      <Paper withBorder p="md">
        <Text size="sm" c="dimmed">
          {reasonFor(widget.data, t)}
        </Text>
      </Paper>
    );
  }
  return (
    <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="sm">
      {TILES.map((key) => (
        <Paper key={key} withBorder p="md">
          <Text size="sm" fw={600}>
            {t.counters[key].label}
          </Text>
          <Group gap="xs" align="baseline" wrap="nowrap">
            <Text fz={32} fw={700} lh={1.2}>
              {widget.data[key]}
            </Text>
            <Text size="sm">{t.counters.unit}</Text>
          </Group>
          <Text size="xs" c="dimmed">
            {t.counters[key].hint}
          </Text>
        </Paper>
      ))}
    </SimpleGrid>
  );
}
