/**
 * The month grid of the Events calendar (H-D3c): our own `SimpleGrid cols={7}` (CLAUDE.md keeps
 * `DateInput` for form fields only). From `sm` up a day shows up to three event chips and "N lagi";
 * on a phone it shows only the day number and a dot per event (at most three), and the day picked
 * is listed under the grid by `EventCalendar` — so 375 px stays readable.
 */
import { Anchor, Box, Group, SimpleGrid, Stack, Text, UnstyledButton } from '@mantine/core';
import type { IsoDate } from '@server/metrics/dates';
import { Link } from 'react-router';
import { useLocale, useT } from '~/i18n';
import { type EventListItem, eventHref } from '~/lib/events-api';
import { dayName, inMonthOf, type WeekStart, weekdayHeads } from '~/lib/events-calendar';
import { formatEventTime } from '~/lib/events-format';

/** Chips a desktop day cell lists before "N lagi"; dots a phone cell draws at most. */
export const DAY_CHIPS_MAX = 3;

type Props = {
  days: readonly IsoDate[];
  anchor: IsoDate;
  today: IsoDate;
  selected: IsoDate;
  firstDay: WeekStart;
  byDay: ReadonlyMap<IsoDate, EventListItem[]>;
  timeZone: string;
  onSelect: (day: IsoDate) => void;
};

function Dots({ events }: { events: readonly EventListItem[] }) {
  return (
    <Group gap={2} justify="center" hiddenFrom="sm" aria-hidden mih="0.4rem">
      {events.slice(0, DAY_CHIPS_MAX).map((e) => (
        <Box key={e.id} w="0.4rem" h="0.4rem" bg="var(--mantine-primary-color-filled)" bdrs="xl" />
      ))}
    </Group>
  );
}

function Chip({ event, timeZone }: { event: EventListItem; timeZone: string }) {
  const locale = useLocale();
  return (
    <Anchor
      component={Link}
      to={eventHref(event.id)}
      size="xs"
      truncate
      display="block"
      td={event.canceledAt ? 'line-through' : undefined}
    >
      {formatEventTime(event.startsAt, timeZone, locale)} {event.title}
    </Anchor>
  );
}

function DayCell(p: { day: IsoDate; events: EventListItem[]; props: Props }) {
  const C = useT('events').calendar;
  const locale = useLocale();
  const { day, events, props } = p;
  const isToday = day === props.today;
  const isSelected = day === props.selected;
  const outside = !inMonthOf(day, props.anchor);
  const extra = events.length - DAY_CHIPS_MAX;
  return (
    <Stack
      gap={2}
      p={4}
      miw={0}
      mih={{ base: '3.25rem', sm: '6.5rem' }}
      bdrs="md"
      bd="1px solid var(--mantine-color-default-border)"
      bg={isSelected ? 'var(--mantine-primary-color-light)' : undefined}
      data-day={day}
      data-today={isToday || undefined}
    >
      <UnstyledButton
        onClick={() => props.onSelect(day)}
        aria-pressed={isSelected}
        aria-label={C.dayLabel(dayName(day, locale), events.length)}
        aria-current={isToday ? 'date' : undefined}
        ta="center"
      >
        <Text
          size="sm"
          fw={isToday ? 700 : 500}
          c={isToday ? 'var(--mantine-primary-color-filled)' : outside ? 'dimmed' : undefined}
        >
          {Number(day.slice(8))}
        </Text>
        <Dots events={events} />
      </UnstyledButton>
      <Stack gap={2} visibleFrom="sm" miw={0}>
        {events.slice(0, DAY_CHIPS_MAX).map((e) => (
          <Chip key={e.id} event={e} timeZone={props.timeZone} />
        ))}
        {extra > 0 && (
          <UnstyledButton onClick={() => props.onSelect(day)}>
            <Text size="xs" c="dimmed">
              {C.more(extra)}
            </Text>
          </UnstyledButton>
        )}
      </Stack>
    </Stack>
  );
}

export function CalendarMonth(props: Props) {
  const locale = useLocale();
  return (
    <Stack gap={4}>
      <SimpleGrid cols={7} spacing={4} aria-hidden>
        {weekdayHeads(props.firstDay, locale).map((name) => (
          <Text key={name} size="xs" c="dimmed" ta="center" fw={700}>
            {name}
          </Text>
        ))}
      </SimpleGrid>
      <SimpleGrid cols={7} spacing={4} verticalSpacing={4}>
        {props.days.map((day) => (
          <DayCell key={day} day={day} events={props.byDay.get(day) ?? []} props={props} />
        ))}
      </SimpleGrid>
    </Stack>
  );
}
