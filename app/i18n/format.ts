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
