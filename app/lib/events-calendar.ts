/**
 * Pure date side of the Events calendar (H-D3c / E-14): which days a month or a week shows, the
 * `?from=&to=` window that asks the list endpoint for exactly those days, and which events land on
 * which day. Days are `YYYY-MM-DD` in the team zone; "today" is the server's (`clock.today`), never
 * the browser's, and the first day of the week comes from `FIRST_DAY_OF_WEEK`.
 */
import { EVENT_TAB_DEFAULT } from '@server/event/events.dto';
import { diffDays, type IsoDate, shiftDate } from '@server/metrics/dates';
import { DEFAULT_LOCALE, type Locale, localeTag, longDayText } from '~/i18n';
import type { EventListItem } from './events-api';
import type { EventFilters, EventListQuery } from './events-filters';
import { dayKeyOf } from './events-format';

/** Month grid or a week as seven day lists. */
export type CalendarScale = 'bulan' | 'minggu';

/** 0 = Sunday … 6 = Saturday, the numbering of `Date#getUTCDay` and Mantine's `DayOfWeek`. */
export type WeekStart = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Events one calendar request asks for per page: the API maximum, so a month is rarely two pages. */
export const CALENDAR_PAGE_SIZE = 100;
/** Pages fetched for one window at most; past this the calendar says some events are left out. */
export const CALENDAR_PAGES_MAX = 5;

const DAYS_PER_WEEK = 7;
const MS_BEFORE_END = 1;

/** Both ends counted: the days a calendar shows, and the window the API is asked for. */
export type CalendarWindow = { from: IsoDate; to: IsoDate };

const weekdayOf = (day: IsoDate): number => new Date(`${day}T00:00:00Z`).getUTCDay();

/** The first day of the week `day` falls in. */
export function weekStartOf(day: IsoDate, first: WeekStart): IsoDate {
  return shiftDate(day, -((weekdayOf(day) - first + DAYS_PER_WEEK) % DAYS_PER_WEEK));
}

const monthStart = (day: IsoDate): IsoDate => `${day.slice(0, 8)}01` as IsoDate;

function monthEnd(day: IsoDate): IsoDate {
  const d = new Date(`${monthStart(day)}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return d.toISOString().slice(0, 10) as IsoDate;
}

/** A month padded to whole weeks (35 or 42 days), or one week; always inside the API's 92 days. */
export function calendarWindow(anchor: IsoDate, scale: CalendarScale, first: WeekStart) {
  if (scale === 'minggu') {
    const from = weekStartOf(anchor, first);
    return { from, to: shiftDate(from, DAYS_PER_WEEK - 1) };
  }
  const from = weekStartOf(monthStart(anchor), first);
  const lastWeek = weekStartOf(monthEnd(anchor), first);
  return { from, to: shiftDate(lastWeek, DAYS_PER_WEEK - 1) };
}

/** Every day of a window, in order. */
export function windowDays(w: CalendarWindow): IsoDate[] {
  return Array.from({ length: diffDays(w.from, w.to) + 1 }, (_, i) => shiftDate(w.from, i));
}

/** The previous or next month (the same day, clamped to the month's length) or week. */
export function shiftAnchor(anchor: IsoDate, scale: CalendarScale, step: 1 | -1): IsoDate {
  if (scale === 'minggu') return shiftDate(anchor, step * DAYS_PER_WEEK);
  const target = new Date(`${monthStart(anchor)}T00:00:00Z`);
  target.setUTCMonth(target.getUTCMonth() + step);
  const first = target.toISOString().slice(0, 10) as IsoDate;
  const day = Math.min(Number(anchor.slice(8, 10)), Number(monthEnd(first).slice(8, 10)));
  return `${first.slice(0, 8)}${String(day).padStart(2, '0')}` as IsoDate;
}

/** Whether `day` is in the month of `anchor` (the padding days of a month grid are not). */
export const inMonthOf = (day: IsoDate, anchor: IsoDate): boolean =>
  day.slice(0, 7) === anchor.slice(0, 7);

/** The list query of a calendar window: the list's own filters, the window instead of the tab. */
export function toCalendarQuery(f: EventFilters, w: CalendarWindow): EventListQuery {
  return {
    // The tab only sets the order once a window is given: `upcoming` runs forwards in time.
    tab: EVENT_TAB_DEFAULT,
    ...(f.jenis ? { kind: f.jenis } : {}),
    ...(f.proyek ? { projectId: f.proyek } : {}),
    ...(f.q.trim() ? { q: f.q.trim() } : {}),
    from: w.from,
    to: w.to,
    limit: CALENDAR_PAGE_SIZE,
  };
}

/**
 * Events under every window day they touch, in the order given (the server sorts by start). An
 * event that runs past midnight shows on each of its days; one that ends at 00.00 exactly does not
 * reach the next day.
 */
export function eventsByDay(
  items: readonly EventListItem[],
  w: CalendarWindow,
  timeZone: string,
): Map<IsoDate, EventListItem[]> {
  const byDay = new Map<IsoDate, EventListItem[]>();
  for (const item of items) {
    const first = dayKeyOf(item.startsAt, timeZone);
    const lastInstant = new Date(Date.parse(item.endsAt) - MS_BEFORE_END).toISOString();
    const last = dayKeyOf(lastInstant, timeZone);
    let day = first < w.from ? w.from : first;
    const end = last > w.to ? w.to : last;
    while (day <= end) {
      const list = byDay.get(day);
      if (list) list.push(item);
      else byDay.set(day, [item]);
      day = shiftDate(day, 1);
    }
  }
  return byDay;
}

// Labels are formatted on the UTC midnight of a `YYYY-MM-DD`, so no zone can move them a day.
const labelFormats = new Map<string, Intl.DateTimeFormat>();
function label(
  day: IsoDate,
  options: Intl.DateTimeFormatOptions,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = labelFormats.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(localeTag(locale), { ...options, timeZone: 'UTC' });
    labelFormats.set(key, f);
  }
  return f.format(new Date(`${day}T00:00:00Z`));
}

/** Column heads of a grid starting on `first`: `Sen … Min` for a Monday-first week. */
export function weekdayHeads(first: WeekStart, locale: Locale = DEFAULT_LOCALE): string[] {
  // 2026-11-01 is a Sunday (weekday 0); the week from it, rotated, gives every short name once.
  const sunday = '2026-11-01' as IsoDate;
  return Array.from({ length: DAYS_PER_WEEK }, (_, i) =>
    label(shiftDate(sunday, (first + i) % DAYS_PER_WEEK), { weekday: 'short' }, locale),
  );
}

/** `November 2026` for a month; `23–29 Nov 2026`, or `30 Nov – 6 Des 2026` across months, for a week. */
export function calendarTitle(
  anchor: IsoDate,
  scale: CalendarScale,
  first: WeekStart,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (scale === 'bulan') return label(anchor, { month: 'long', year: 'numeric' }, locale);
  const w = calendarWindow(anchor, scale, first);
  const year = w.to.slice(0, 4);
  const end = label(w.to, { day: 'numeric', month: 'short' }, locale);
  if (w.from.slice(0, 7) === w.to.slice(0, 7)) return `${Number(w.from.slice(8))}–${end} ${year}`;
  const sameYear = w.from.slice(0, 4) === year;
  const start = label(
    w.from,
    { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) },
    locale,
  );
  return `${start} – ${end} ${year}`;
}

/** `Rabu, 25 November 2026`: the full name of a day, for the day buttons of the grid. */
export const dayName = (day: IsoDate, locale: Locale = DEFAULT_LOCALE): string =>
  longDayText(new Date(`${day}T00:00:00Z`), locale, { timeZone: 'UTC', year: true });
