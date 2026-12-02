/** Locale-aware formatting helpers: BCP 47 tags, plural categories, dayjs locale names. Pure. */
import type { Locale } from './types';

/** Intl tag per language; English is en-GB so dates read "2 Dec 2026" (owner decision). */
export function localeTag(locale: Locale): string {
  return locale === 'id' ? 'id-ID' : 'en-GB';
}

/** dayjs locale name (the locale file is imported in app/root.tsx). */
export function dayjsLocale(locale: Locale): string {
  return locale === 'id' ? 'id' : 'en-gb';
}

/** Picks the singular or plural form for `n`; Indonesian has one form, so `other` always applies there. */
export function plural(locale: Locale, n: number, forms: { one: string; other: string }): string {
  return new Intl.PluralRules(localeTag(locale)).select(n) === 'one' ? forms.one : forms.other;
}

const longDayFormats = new Map<string, Intl.DateTimeFormat>();

/**
 * `Rabu, 2 Desember 2026` / `Wednesday, 2 December 2026`: weekday, day, month and optional year. The
 * pieces come from Intl but the punctuation is ours, because ICU versions disagree on it (the server's
 * "Wednesday 2 December" vs the browser's "Wednesday, 2 December") and a mismatch breaks hydration.
 */
export function longDayText(
  date: Date,
  locale: Locale,
  options: { timeZone: string; year: boolean },
): string {
  const key = `${locale}|${options.timeZone}|${options.year}`;
  let f = longDayFormats.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(localeTag(locale), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      ...(options.year ? { year: 'numeric' } : {}),
      timeZone: options.timeZone,
    });
    longDayFormats.set(key, f);
  }
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    f.formatToParts(date).find((p) => p.type === type)?.value ?? '';
  const dayMonth = `${part('day')} ${part('month')}`;
  return `${part('weekday')}, ${options.year ? `${dayMonth} ${part('year')}` : dayMonth}`;
}
