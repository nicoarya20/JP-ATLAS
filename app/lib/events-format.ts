/**
 * Pure helpers for how an event reads in the list: times, day headings and status. Every function
 * takes the clock (`now`, `today`, team zone) from the SSR loader, so server and browser print the
 * same text and no day boundary comes from the browser's own clock or zone (R03 D9).
 */
import { diffDays, type IsoDate, isoDateIn } from '@server/metrics/dates';
import type { EventKind } from '@server/pm/enums';
import { DEFAULT_LOCALE, type Locale, localeTag, NAMESPACES } from '~/i18n';
import type { EventListItem } from './events-api';

/** "Now" as the loader saw it, and the team zone (`APP_TIME_ZONE`) every event time is shown in. */
export type EventsClock = { now: number; today: IsoDate; timeZone: string };

/** Indonesian labels; components use `eventKindLabels(locale)` or `useT('events').format.kinds`. */
export const EVENT_KIND_LABELS: Record<EventKind, string> = NAMESPACES.events.id.format.kinds;

/** Kind labels in `locale`. */
export const eventKindLabels = (locale: Locale): Record<EventKind, string> =>
  NAMESPACES.events[locale].format.kinds;

/** What the badge says about an event right now, worked out from its own times and `canceledAt`. */
export type EventStatus = 'canceled' | 'ongoing' | 'ended' | 'scheduled';

/** Indonesian labels; components use `useT('events').format.statuses`. */
export const EVENT_STATUS_LABELS: Record<Exclude<EventStatus, 'scheduled'>, string> = NAMESPACES
  .events.id.format.statuses;

export function eventStatus(
  e: Pick<EventListItem, 'startsAt' | 'endsAt' | 'canceledAt'>,
  now: number,
): EventStatus {
  if (e.canceledAt) return 'canceled';
  if (Date.parse(e.endsAt) <= now) return 'ended';
  return Date.parse(e.startsAt) <= now ? 'ongoing' : 'scheduled';
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(
  key: string,
  zone: string,
  options: Intl.DateTimeFormatOptions,
  locale: Locale = DEFAULT_LOCALE,
) {
  const id = `${key}|${zone}|${locale}`;
  let f = formatters.get(id);
  if (!f) {
    f = new Intl.DateTimeFormat(localeTag(locale), { ...options, timeZone: zone });
    formatters.set(id, f);
  }
  return f;
}

/** Calendar day (`YYYY-MM-DD`) of an instant in the team zone; midnight belongs to the new day. */
export const dayKeyOf = (iso: string, timeZone: string): IsoDate =>
  isoDateIn(new Date(iso), timeZone);

/** `09.00` in the team zone. */
export const formatEventTime = (
  iso: string,
  timeZone: string,
  locale: Locale = DEFAULT_LOCALE,
): string =>
  formatter(
    'time',
    timeZone,
    { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
    locale,
  ).format(new Date(iso));

/** `Selasa, 20 Oktober 2026` in the team zone, for the detail page. */
export const formatEventDay = (
  iso: string,
  timeZone: string,
  locale: Locale = DEFAULT_LOCALE,
): string =>
  formatter(
    'day',
    timeZone,
    { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
    locale,
  ).format(new Date(iso));

/** `09.00–10.00`; an event that ends on another day names that day: `23.00–21 Okt 01.00`. */
export function formatTimeRange(
  e: Pick<EventListItem, 'startsAt' | 'endsAt'>,
  timeZone: string,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const start = formatEventTime(e.startsAt, timeZone, locale);
  const end = formatEventTime(e.endsAt, timeZone, locale);
  if (dayKeyOf(e.startsAt, timeZone) === dayKeyOf(e.endsAt, timeZone)) return `${start}–${end}`;
  const day = formatter('short-day', 'UTC', { day: 'numeric', month: 'short' }, locale).format(
    new Date(`${dayKeyOf(e.endsAt, timeZone)}T00:00:00Z`),
  );
  return `${start}–${day} ${end}`;
}

/** Where it happens: the written place, else "Online" for a meeting link; null when neither is known. */
export function locationLabel(
  e: Pick<EventListItem, 'locationType' | 'locationText'>,
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  const text = e.locationText?.trim();
  if (text) return text;
  return e.locationType === 'online' ? NAMESPACES.events[locale].format.online : null;
}

/** The meeting link as an `href` only when it is an http(s) address; `javascript:`, `data:` and junk give null (show as plain text). */
export function safeMeetingHref(url: string | null): string | null {
  if (!url) return null;
  try {
    const { protocol } = new URL(url.trim());
    return protocol === 'https:' || protocol === 'http:' ? url.trim() : null;
  } catch {
    // Not a URL at all: the place text still shows, only the "Buka tautan rapat" button is left out.
    return null;
  }
}

const relativeDays = (locale: Locale): Record<number, string> => {
  const f = NAMESPACES.events[locale].format;
  return { [-1]: f.yesterday, 0: f.today, 1: f.tomorrow };
};

/** `Hari ini · Selasa, 20 Oktober`, `Besok · …`, `Kemarin · …`; any other day is just `Rabu, 21 Oktober`. */
export function dayHeading(
  dayKey: IsoDate,
  today: IsoDate,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const date = new Date(`${dayKey}T00:00:00Z`);
  const sameYear = dayKey.slice(0, 4) === today.slice(0, 4);
  const full = formatter(
    sameYear ? 'heading' : 'heading-year',
    'UTC',
    {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      ...(sameYear ? {} : { year: 'numeric' }),
    },
    locale,
  ).format(date);
  const relative = relativeDays(locale)[diffDays(today, dayKey)];
  return relative ? `${relative} · ${full}` : full;
}

export type EventDayGroup = { key: IsoDate; heading: string; items: EventListItem[] };

/**
 * Events under one heading per team-zone day, in the order given (the server already sorts by time
 * in the tab's own direction, so neighbours share a day and the group order is the list order).
 */
export function groupByDay(
  items: readonly EventListItem[],
  clock: EventsClock,
  locale: Locale = DEFAULT_LOCALE,
): EventDayGroup[] {
  const groups: EventDayGroup[] = [];
  for (const item of items) {
    const key = dayKeyOf(item.startsAt, clock.timeZone);
    const last = groups.at(-1);
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, heading: dayHeading(key, clock.today, locale), items: [item] });
  }
  return groups;
}
