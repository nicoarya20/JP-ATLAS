/**
 * Time scale of the task timeline: weeks for a short range, whole months for a long one, with
 * tick labels in the page language. Pure day arithmetic on `YYYY-MM-DD` day numbers; nothing reads the clock.
 */
import {
  buildMonths,
  fromDayNum,
  type MonthTick,
  monthLabel,
  monthStart,
  yearMonthOf,
} from '~/components/projects/gantt-dates';
import { localeTag } from '~/i18n/format';
import { DEFAULT_LOCALE, type Locale } from '~/i18n/types';
import { FIRST_DAY_OF_WEEK } from '~/lib/date-config';

export type TaskGanttScale = 'week' | 'month';

/** One column of the header: its label and where it sits, as shares of the whole range. */
export type TimeTick = { key: string; label: string; leftPct: number; widthPct: number };

/** Sizing knobs of the task timeline, in rem at text scale 1. */
export const TASK_GANTT = {
  /** Ranges up to this many days (12 weeks) get week columns; longer ones get months. */
  WEEK_SCALE_MAX_DAYS: 84,
  /** Width of one day: wide enough on the week scale to tell the days of a task apart. */
  REM_PER_DAY_WEEK: 1.1,
  REM_PER_DAY_MONTH: 0.3,
  MIN_TIMELINE_REM: 36,
  MAX_TIMELINE_REM: 240,
  /** Smallest bar, so a one-day task stays visible in a year-long range. */
  MIN_BAR_PCT: 0.6,
  /** A task with only a start date gets a stub this many days long (open-ended). */
  START_ONLY_DAYS: 3,
  /** Most month columns ever drawn; a longer range (a mistyped year) is coarsened (PD-01). */
  MAX_MONTH_TICKS: 120,
} as const;

const PCT = 100;
const DAYS_PER_WEEK = 7;
/** 1970-01-01 (day 0) was a Thursday; JS weekdays count Sunday as 0. */
const EPOCH_WEEKDAY = 4;

/** Weekday of a day number, 0 = Sunday … 6 = Saturday. */
export const weekdayOf = (n: number) =>
  (((n + EPOCH_WEEKDAY) % DAYS_PER_WEEK) + DAYS_PER_WEEK) % DAYS_PER_WEEK;

/** The first day (per `FIRST_DAY_OF_WEEK`, Monday) of the week holding day `n`. */
export const weekStartOf = (n: number, firstDay: number = FIRST_DAY_OF_WEEK) =>
  n - ((weekdayOf(n) - firstDay + DAYS_PER_WEEK) % DAYS_PER_WEEK);

/** "5 Okt", "5 Okt 2026" with the year (English: "5 Oct"): month names of the page language, fixed on UTC days. */
const FORMATS = new Map<string, Intl.DateTimeFormat>();
function dayFormat(locale: Locale, withYear: boolean): Intl.DateTimeFormat {
  const key = `${locale}:${withYear}`;
  let fmt = FORMATS.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(localeTag(locale), {
      day: 'numeric',
      month: 'short',
      ...(withYear ? { year: 'numeric' } : {}),
      timeZone: 'UTC',
    });
    FORMATS.set(key, fmt);
  }
  return fmt;
}

/** "Okt 2026" / "Oct 2026" for a month column. */
function monthColumnLabel(m: Pick<MonthTick, 'year' | 'month'>, locale: Locale): string {
  if (locale === 'id') return monthLabel(m);
  const d = new Date(Date.UTC(m.year, m.month - 1, 1));
  return new Intl.DateTimeFormat(localeTag(locale), {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}
const dateOfDay = (n: number) => new Date(`${fromDayNum(n)}T00:00:00Z`);

/** The scale a range of `spanDays` days (first to last dated day, inclusive) is drawn on. */
export const scaleFor = (spanDays: number): TaskGanttScale =>
  spanDays <= TASK_GANTT.WEEK_SCALE_MAX_DAYS ? 'week' : 'month';

/** The drawn range around the dated days `lo..hi`: whole weeks or whole months, inclusive. */
export function rangeFor(scale: TaskGanttScale, lo: number, hi: number) {
  if (scale === 'week')
    return { first: weekStartOf(lo), last: weekStartOf(hi) + DAYS_PER_WEEK - 1 };
  const min = yearMonthOf(lo);
  const max = yearMonthOf(hi);
  return { first: monthStart(min.y, min.m), last: monthStart(max.y, max.m + 1) - 1 };
}

/**
 * Week columns from `first` (a week start) to `last`. The first column and every column that
 * starts a new year carry the year, so a range across New Year still reads unambiguously.
 */
function weekTicks(first: number, total: number, locale: Locale): TimeTick[] {
  const ticks: TimeTick[] = [];
  let prevYear: number | null = null;
  for (let n = first; n < first + total; n += DAYS_PER_WEEK) {
    const date = dateOfDay(n);
    const year = date.getUTCFullYear();
    const fmt = dayFormat(locale, prevYear !== year);
    ticks.push({
      key: fromDayNum(n),
      label: fmt.format(date),
      leftPct: ((n - first) / total) * PCT,
      widthPct: (DAYS_PER_WEEK / total) * PCT,
    });
    prevYear = year;
  }
  return ticks;
}

/** The header columns of a range `first..last` (day numbers, inclusive) on `scale`. */
export function ticksFor(
  scale: TaskGanttScale,
  first: number,
  last: number,
  locale: Locale = DEFAULT_LOCALE,
): TimeTick[] {
  const total = last - first + 1;
  if (scale === 'week') return weekTicks(first, total, locale);
  return buildMonths(
    first,
    total,
    yearMonthOf(first),
    yearMonthOf(last),
    TASK_GANTT.MAX_MONTH_TICKS,
  ).map((m) => ({
    key: m.key,
    label: monthColumnLabel(m, locale),
    leftPct: m.leftPct,
    widthPct: m.widthPct,
  }));
}

/** Width of the timeline in rem for `total` days on `scale`, kept readable and bounded. */
export function timelineRemFor(scale: TaskGanttScale, total: number): number {
  const perDay = scale === 'week' ? TASK_GANTT.REM_PER_DAY_WEEK : TASK_GANTT.REM_PER_DAY_MONTH;
  return Math.min(
    TASK_GANTT.MAX_TIMELINE_REM,
    Math.max(TASK_GANTT.MIN_TIMELINE_REM, total * perDay),
  );
}

/**
 * One CSS `background-image` with a 1 px line at every tick, so a row costs one element however
 * many columns it crosses (the same trick as the project timeline, PD-01).
 */
export function tickGridImage(ticks: readonly TimeTick[], color: string): string {
  if (ticks.length === 0) return 'none';
  const stops = ticks.flatMap((t) => {
    const from = `calc(${t.leftPct}% - 0.5px)`;
    const to = `calc(${t.leftPct}% + 0.5px)`;
    return [`transparent ${from}`, `${color} ${from}`, `${color} ${to}`, `transparent ${to}`];
  });
  return `linear-gradient(to right, ${stops.join(', ')})`;
}
