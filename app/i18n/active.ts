/**
 * The language of the browser tab, for code that cannot call hooks (toast helpers, `describeApiError`,
 * default date formatters). `LocaleProvider` sets it on the client; on the server it stays Indonesian,
 * because server code takes the request's locale explicitly (see server/i18n/translate.ts).
 */
import { DEFAULT_LOCALE, type Locale } from './types';

let active: Locale = DEFAULT_LOCALE;

/** Called by `LocaleProvider` on the client only; a server write would leak between requests. */
export function setActiveLocale(locale: Locale): void {
  if (typeof window !== 'undefined') active = locale;
}

/** The language the tab currently renders in. */
export function getActiveLocale(): Locale {
  return active;
}
