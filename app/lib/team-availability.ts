/** Pure wording of the leave status on Team cards and profiles ("Cuti sampai 16 Okt"). */
import type { TeamAvailability } from '@server/team/team.dto';
import { DEFAULT_LOCALE, type Locale, localeTag, NAMESPACES } from '~/i18n';

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `YYYY-MM-DD` as day and short Indonesian month, "2026-10-16" → "16 Okt"; anything else comes back unchanged. */
export function shortDate(iso: string, locale: Locale = DEFAULT_LOCALE): string {
  const m = ISO_DATE.exec(iso);
  const month = m ? MONTHS_SHORT[Number(m[2]) - 1] : undefined;
  if (!m || !month) return iso;
  if (locale === 'id') return `${Number(m[3])} ${month}`;
  // English: "16 Oct" from Intl, so the month names are not copied into a second table.
  return new Intl.DateTimeFormat(localeTag(locale), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
}

/** The line to show for a person's availability, or null when nothing should be drawn (never "Tersedia"). */
export function availabilityText(
  a: TeamAvailability | undefined,
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  return a ? NAMESPACES.team[locale].availability.until(shortDate(a.until, locale)) : null;
}
