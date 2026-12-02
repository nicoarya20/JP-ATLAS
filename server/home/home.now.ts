/** The `HomeNow` of a request: greeting, date and clock label in the team zone (never the browser's). */
import { localeTag } from '../../app/i18n/format';
import { DEFAULT_LOCALE, type Locale } from '../locale';
import { isoDateIn } from '../metrics/dates';
import { getMetrics } from '../pm/metrics-env';
import { greetingFor } from './home.copy';
import type { HomeNow } from './home.dto';

const formatter = (
  timeZone: string,
  opts: Intl.DateTimeFormatOptions,
  locale: Locale = DEFAULT_LOCALE,
) => new Intl.DateTimeFormat(localeTag(locale), { timeZone, ...opts });

/** `07.30` in `timeZone`; id-ID writes the colon as a dot, which is how people here read the clock. */
export function clockLabel(at: Date, timeZone: string, locale: Locale = DEFAULT_LOCALE): string {
  return formatter(
    timeZone,
    { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
    locale,
  ).format(at);
}

/** Hour of the day (0-23) in `timeZone`. */
export function hourIn(at: Date, timeZone: string): number {
  const part = formatter(timeZone, { hour: 'numeric', hourCycle: 'h23' })
    .formatToParts(at)
    .find((p) => p.type === 'hour');
  return Number(part?.value ?? 0);
}

/** Weekday name of a calendar date (`YYYY-MM-DD`), e.g. "Selasa" or "Tuesday"; the date is read as plain UTC, so no zone shifts it. */
export function weekdayOf(day: string, locale: Locale = DEFAULT_LOCALE): string {
  return formatter('UTC', { weekday: 'long' }, locale).format(new Date(`${day}T00:00:00Z`));
}

/** "Now" of one request; `at` is injectable so tests can place the request in time. */
export function homeNow(
  at: Date = new Date(),
  timeZone: string = getMetrics().TIME_ZONE,
  locale: Locale = DEFAULT_LOCALE,
): HomeNow {
  return {
    iso: at.toISOString(),
    today: isoDateIn(at, timeZone),
    timeZone,
    greeting: greetingFor(hourIn(at, timeZone)),
    dateLabel: formatter(
      timeZone,
      { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
      locale,
    ).format(at),
    timeLabel: clockLabel(at, timeZone, locale),
  };
}
