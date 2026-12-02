import dayjs from 'dayjs';
import 'dayjs/locale/id';
import 'dayjs/locale/en-gb';
import { dayjsLocale } from '~/i18n/format';
import { NAMESPACES } from '~/i18n/registry';
import { DEFAULT_LOCALE, type Locale } from '~/i18n/types';

/** Formats a server-provided reset instant for the user, e.g. "2 Des 2026 00.00" ("2 Dec 2026 00:00"). */
export function formatResetAt(
  resetAt: string | undefined,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const tomorrow = NAMESPACES.assistant[locale].tomorrow;
  if (!resetAt) return tomorrow;
  const d = dayjs(resetAt);
  return d.isValid()
    ? d
        .locale(dayjsLocale(locale))
        .format(locale === 'id' ? 'D MMM YYYY HH.mm' : 'D MMM YYYY HH:mm')
    : tomorrow;
}

/** Message shown when the daily limit is reached. */
export function quotaMessage(resetAt: string | undefined, locale: Locale = DEFAULT_LOCALE): string {
  const t = NAMESPACES.assistant[locale];
  return t.quotaMessage(t.quotaTitle, formatResetAt(resetAt, locale));
}

/** Counter text of the daily usage, e.g. "3/30 pesan hari ini". */
export function usageText(used: number, limit: number, locale: Locale = DEFAULT_LOCALE): string {
  return NAMESPACES.assistant[locale].usage(used, limit);
}
