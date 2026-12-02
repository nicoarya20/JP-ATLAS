/**
 * The Calendar view of `/app/events` (H-D3c / E-14): a month grid or a week of day lists, moved
 * with ‹ › and "Hari ini". It asks the list endpoint for exactly the window it draws
 * (`?from=&to=`, A9) and follows `nextCursor` for that window only, so a month is one request in
 * practice and never one request per day. The month, the scale and the picked day live in the URL.
 */
import { ActionIcon, Alert, Button, Group, SegmentedControl, Stack, Title } from '@mantine/core';
import type { IsoDate } from '@server/metrics/dates';
import { useEffect } from 'react';
import { FiChevronLeft, FiChevronRight, FiInfo } from 'react-icons/fi';
import { useLocale, useT } from '~/i18n';
import { FIRST_DAY_OF_WEEK } from '~/lib/date-config';
import { type EventsSeed, uniqueEvents, useEventPages } from '~/lib/events-api';
import {
  CALENDAR_PAGES_MAX,
  calendarTitle,
  calendarWindow,
  eventsByDay,
  shiftAnchor,
  toCalendarQuery,
  type WeekStart,
  windowDays,
} from '~/lib/events-calendar';
import { dayPatch, type EventFilters, type EventScale, scalePatch } from '~/lib/events-filters';
import type { EventsClock } from '~/lib/events-format';
import { describeApiError } from '~/lib/http';
import type { FilterPatch } from '~/lib/use-url-filters';
import { CalendarDayList } from './CalendarDayList';
import { CalendarMonth } from './CalendarMonth';
import { EventLoadError } from './EventLoadError';

/** The previous window stays readable but visibly out of date while the next one loads. */
const STALE_OPACITY = 0.6;
const FIRST_DAY = FIRST_DAY_OF_WEEK as WeekStart;

const scaleOptions = (C: {
  month: string;
  week: string;
}): { value: EventScale; label: string }[] => [
  { value: 'bulan', label: C.month },
  { value: 'minggu', label: C.week },
];

type Props = {
  filters: EventFilters;
  seed: EventsSeed;
  clock: EventsClock;
  onChange: (patch: FilterPatch) => void;
};

export function EventCalendar({ filters, seed, clock, onChange }: Props) {
  const C = useT('events').calendar;
  const locale = useLocale();
  const scale = filters.skala;
  const anchor: IsoDate = filters.tanggal || clock.today;
  const span = calendarWindow(anchor, scale, FIRST_DAY);
  const pages = useEventPages(toCalendarQuery(filters, span), seed);
  const loadedPages = pages.data?.pages.length ?? 0;
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = pages;
  // A busy window needs more than one page; follow the cursor up to a cap, never per day.
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && loadedPages < CALENDAR_PAGES_MAX) {
      void fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, loadedPages, fetchNextPage]);
  const truncated = hasNextPage && loadedPages >= CALENDAR_PAGES_MAX;
  const byDay = eventsByDay(uniqueEvents(pages.data?.pages ?? []), span, clock.timeZone);
  const go = (day: IsoDate) => onChange(dayPatch(day, clock.today));
  const month = scale === 'bulan';

  return (
    <Stack gap="md">
      <Group justify="space-between" gap="sm" wrap="wrap">
        <Group gap="xs" wrap="wrap">
          <ActionIcon
            variant="default"
            aria-label={month ? C.prevMonth : C.prevWeek}
            onClick={() => go(shiftAnchor(anchor, scale, -1))}
          >
            <FiChevronLeft size="1.25em" aria-hidden />
          </ActionIcon>
          <ActionIcon
            variant="default"
            aria-label={month ? C.nextMonth : C.nextWeek}
            onClick={() => go(shiftAnchor(anchor, scale, 1))}
          >
            <FiChevronRight size="1.25em" aria-hidden />
          </ActionIcon>
          <Title order={2} size="h3" aria-live="polite">
            {calendarTitle(anchor, scale, FIRST_DAY, locale)}
          </Title>
        </Group>
        <Group gap="xs" wrap="wrap">
          <Button
            variant="default"
            onClick={() => go(clock.today)}
            disabled={anchor === clock.today}
          >
            {C.today}
          </Button>
          <SegmentedControl
            aria-label={C.scaleLabel}
            value={scale}
            onChange={(v) => onChange(scalePatch(v as EventScale))}
            data={scaleOptions(C)}
          />
        </Group>
      </Group>
      {pages.isError && (
        <EventLoadError
          message={describeApiError(pages.error)}
          retrying={pages.isFetching}
          onRetry={() => void pages.refetch()}
        />
      )}
      {truncated && (
        <Alert color="warn" icon={<FiInfo size="1.25em" aria-hidden />}>
          {C.truncated}
        </Alert>
      )}
      <Stack
        gap="md"
        aria-busy={pages.isPending || pages.isPlaceholderData}
        aria-label={pages.isPending ? C.loading : undefined}
        opacity={pages.isPending || pages.isPlaceholderData ? STALE_OPACITY : 1}
      >
        {month ? (
          <>
            <CalendarMonth
              days={windowDays(span)}
              anchor={anchor}
              today={clock.today}
              selected={anchor}
              firstDay={FIRST_DAY}
              byDay={byDay}
              timeZone={clock.timeZone}
              onSelect={go}
            />
            <CalendarDayList day={anchor} events={byDay.get(anchor) ?? []} clock={clock} />
          </>
        ) : (
          windowDays(span).map((day) => (
            <CalendarDayList key={day} day={day} events={byDay.get(day) ?? []} clock={clock} />
          ))
        )}
      </Stack>
    </Stack>
  );
}
