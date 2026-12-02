/** Clock time of an instant in the team zone, written the way the reader's language writes it. */
import { localeTag } from '~/i18n/format';
import { DEFAULT_LOCALE, type Locale } from '~/i18n/types';

const formatters = new Map<string, Intl.DateTimeFormat>();

/** `09.00` in Indonesian, `09:00` in English; always 24-hour, in `timeZone`. */
export function formatTimeOfDay(
  iso: string,
  timeZone: string,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const key = `${locale}|${timeZone}`;
  let fmt = formatters.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(localeTag(locale), {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone,
    });
    formatters.set(key, fmt);
  }
  return fmt.format(new Date(iso));
}

/** `15 Okt` / `15 Oct` in `timeZone`: the day and the short month of an instant. */
export function formatShortDay(
  iso: string,
  timeZone: string,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const key = `day|${locale}|${timeZone}`;
  let fmt = formatters.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(localeTag(locale), {
      day: 'numeric',
      month: 'short',
      timeZone,
    });
    formatters.set(key, fmt);
  }
  return fmt.format(new Date(iso));
}
