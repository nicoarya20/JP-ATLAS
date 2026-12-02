import { Text } from '@mantine/core';
import { METRICS } from '@server/metrics/config';
import { diffDays, type IsoDate, isoDateIn } from '@server/metrics/dates';
import { localeTag } from '~/i18n/format';
import { useLocale } from '~/i18n/locale.context';
import { NAMESPACES } from '~/i18n/registry';
import { DEFAULT_LOCALE, type Locale } from '~/i18n/types';
import { useTimeFormat } from '~/lib/time-format';

type Props = {
  /** `YYYY-MM-DD` for `date`/`due`; an ISO instant for `datetime`/`relative` (and `date`). */
  value: string;
  mode: 'date' | 'datetime' | 'relative' | 'due';
  /** Overrides "today" for `due` (tests, or a server-decided day); defaults to the team zone's today. */
  today?: IsoDate;
  /** A finished task is never "late", so `due` skips the red warning. */
  settled?: boolean;
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const dateFmts = new Map<Locale, Intl.DateTimeFormat>();
function dateFmt(locale: Locale): Intl.DateTimeFormat {
  let fmt = dateFmts.get(locale);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(localeTag(locale), {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC', // the calendar date is already decided; shifting it by a zone would move the day
    });
    dateFmts.set(locale, fmt);
  }
  return fmt;
}
const INVALID = '—';

/** "31 Okt 2026" for a `YYYY-MM-DD` date, or for an instant read as a day in the team zone. */
export function formatCalendarDate(value: string, locale: Locale = DEFAULT_LOCALE): string {
  const day = ISO_DATE_RE.test(value) ? value : instantDay(value);
  return day ? dateFmt(locale).format(new Date(`${day}T00:00:00Z`)) : INVALID;
}

function instantDay(value: string): IsoDate | null {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : isoDateIn(d, METRICS.TIME_ZONE);
}

/** The relative note alone ("3 hari lagi", "terlambat 2 hari"); null for a malformed date. */
export function dueNote(
  value: IsoDate,
  today: IsoDate,
  locale: Locale = DEFAULT_LOCALE,
): { note: string; late: boolean } | null {
  const due = NAMESPACES.common[locale].due;
  if (!ISO_DATE_RE.test(value)) return null;
  const days = diffDays(today, value);
  let note: string;
  if (days === 0) note = due.today;
  else if (days === 1) note = due.tomorrow;
  else note = days > 1 ? due.later(days) : due.late(-days);
  return { note, late: days < 0 };
}

/** Due date plus the relative note (K16): "31 Okt 2026 · terlambat 2 hari"; `late` drives the warning colour. */
export function describeDue(
  value: IsoDate,
  today: IsoDate,
  locale: Locale = DEFAULT_LOCALE,
): { text: string; late: boolean } {
  const due = dueNote(value, today, locale);
  if (!due) return { text: INVALID, late: false };
  return { text: `${formatCalendarDate(value, locale)} · ${due.note}`, late: due.late };
}

/** One component for every date on screen, rendered the same on the server and after hydration. */
export function DateText({ value, mode, today, settled }: Props) {
  const t = useTimeFormat();
  const locale = useLocale();
  if (mode === 'due') {
    // Same root clock as the other modes, so SSR and hydration print the same day.
    const day = today ?? isoDateIn(new Date(t.now()), METRICS.TIME_ZONE);
    const due = describeDue(value, day, locale);
    return (
      <Text
        component="time"
        dateTime={value}
        size="sm"
        c={due.late && !settled ? 'danger' : undefined}
      >
        {due.text}
      </Text>
    );
  }
  const text =
    mode === 'date'
      ? formatCalendarDate(value, locale)
      : mode === 'datetime'
        ? t.dateTime(value)
        : t.relative(value);
  return (
    <Text component="time" dateTime={value} size="sm">
      {text}
    </Text>
  );
}
