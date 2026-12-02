import { Anchor, Group, Stack, Text } from '@mantine/core';
import type { HomeAgendaItem } from '@server/home/home.dto';
import { FiCalendar } from 'react-icons/fi';
import { Link } from 'react-router';
import { EmptyState } from '~/components/ui/EmptyState';
import { useLocale, useT } from '~/i18n';
import { eventHref } from '~/lib/events-api';
import { formatTimeOfDay } from '~/lib/time-of-day';
import { HOME_LINKS } from './home.copy';

type Props = { items: HomeAgendaItem[]; timeZone: string };

/** My events still ahead or running, under "Hari ini" and "Besok"; the server decided which day each is. */
export function HomeAgendaList({ items, timeZone }: Props) {
  const t = useT('home');
  const locale = useLocale();
  const days = [
    { day: 'today', label: t.agenda.today },
    { day: 'tomorrow', label: t.agenda.tomorrow },
  ] as const;
  if (items.length === 0) {
    return (
      <EmptyState
        icon={FiCalendar}
        title={t.agenda.empty}
        action={{ label: t.agenda.emptyAction, to: HOME_LINKS.events }}
      />
    );
  }
  return (
    <Stack gap="xs">
      {days.map(({ day, label }) => {
        const rows = items.filter((e) => e.day === day);
        if (rows.length === 0) return null;
        return (
          <Stack key={day} gap="xs">
            <Text size="xs" fw={700} tt="uppercase" c="dimmed">
              {label}
            </Text>
            {rows.map((e) => (
              <Group key={e.id} gap="md" align="flex-start" wrap="nowrap">
                <Text fw={700} flex="0 0 auto">
                  {formatTimeOfDay(e.startsAt, timeZone, locale)}
                </Text>
                <Stack gap={4} miw={0}>
                  <Anchor component={Link} to={eventHref(e.id)} fw={600} c="inherit">
                    {e.title}
                  </Anchor>
                  {e.project && (
                    <Text size="xs" c="dimmed">
                      {e.project.name}
                    </Text>
                  )}
                </Stack>
              </Group>
            ))}
          </Stack>
        );
      })}
    </Stack>
  );
}
