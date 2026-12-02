import { Anchor, Box, Divider, Group, Stack, Text } from '@mantine/core';
import type { HomeDone as Done, Widget } from '@server/home/home.dto';
import { Link } from 'react-router';
import { useT } from '~/i18n';
import { HomeSection, type Retry } from './HomeSection';
import { HOME_LINKS } from './home.copy';

/** "Tasks Completed This Week": what the team finished since Monday, who did it and which day. */
export function HomeDone({ widget, retry }: { widget: Widget<Done>; retry: Retry }) {
  const t = useT('home');
  return (
    <HomeSection title={t.done.title} widget={widget} retry={retry}>
      {({ items, total }) =>
        items.length === 0 ? (
          <Text size="sm" c="dimmed">
            {t.done.empty}
          </Text>
        ) : (
          <>
            <Stack gap={0}>
              {items.map((t, i) => (
                <Box key={t.id}>
                  {i > 0 && <Divider />}
                  <Group justify="space-between" wrap="wrap" gap="xs" py="xs">
                    <Stack gap={0} miw={0} flex="1 1 12rem">
                      <Anchor component={Link} to={`/app/tasks/${t.number}`} c="inherit">
                        {t.title}
                      </Anchor>
                      <Text size="xs" c="dimmed">
                        {t.project.name}
                      </Text>
                    </Stack>
                    <Text size="xs" c="dimmed">
                      {`${t.byName} · ${t.dayLabel}`}
                    </Text>
                  </Group>
                </Box>
              ))}
            </Stack>
            <Anchor component={Link} to={HOME_LINKS.doneTasks} fw={600} size="sm">
              {t.done.more(total)}
            </Anchor>
          </>
        )
      }
    </HomeSection>
  );
}
