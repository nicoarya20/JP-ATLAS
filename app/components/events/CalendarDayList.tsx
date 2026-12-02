/**
 * One day of the Events calendar as a list: the heading (`Hari ini · …`) and the day's events as
 * the same cards the list view uses. The week view is seven of these (P6 E-14: "Minggu = daftar
 * harian"); the month view shows the selected day with it under the grid.
 */
import { Stack, Text } from '@mantine/core';
import type { IsoDate } from '@server/metrics/dates';
import { useLocale, useT } from '~/i18n';
import type { EventListItem } from '~/lib/events-api';
import { dayHeading, type EventsClock } from '~/lib/events-format';
import { EventRow } from './EventRow';

type Props = { day: IsoDate; events: readonly EventListItem[]; clock: EventsClock };

export function CalendarDayList({ day, events, clock }: Props) {
  const C = useT('events').calendar;
  const locale = useLocale();
  const heading = dayHeading(day, clock.today, locale);
  return (
    <Stack gap="xs" component="section" aria-label={heading} data-calendar-day={day}>
      <Text fw={700} size="sm">
        {heading}
      </Text>
      {events.length === 0 ? (
        <Text size="sm" c="dimmed">
          {C.noEvents}
        </Text>
      ) : (
        events.map((event) => <EventRow key={event.id} event={event} clock={clock} />)
      )}
    </Stack>
  );
}
