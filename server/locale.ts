/** Per-user UI language preference: cookie name, accepted values and (de)serialisation. Pure, no env/db. */

export const LOCALES = ['id', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_COOKIE = 'mk-locale';
export const DEFAULT_LOCALE: Locale = 'id';

const ONE_YEAR_SECONDS = 31_536_000;
const COOKIE_PATTERN = new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([^;]*)`);

/** Type guard for the two values the profile CHECK constraint and the cookie accept. */
export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** The language stored in the request cookie, or null when absent or unrecognised (stale or tampered). */
export function readLocaleCookie(request: Request): Locale | null {
  const raw = COOKIE_PATTERN.exec(request.headers.get('cookie') ?? '')?.[1];
  return isLocale(raw) ? raw : null;
}

/**
 * The best supported language in an `Accept-Language` header (highest q first, ties keep header order),
 * or null when none of `id`/`en` is acceptable. Only the primary subtag counts: `en-US` is English.
 */
export function parseAcceptLanguage(header: string | null | undefined): Locale | null {
  if (!header) return null;
  const ranked = header
    .split(',')
    .map((part, index) => {
      const [tag = '', ...params] = part.trim().split(';');
      const q = params.map((p) => /^\s*q=([\d.]+)\s*$/.exec(p)?.[1]).find(Boolean);
      return { primary: tag.trim().toLowerCase().split('-')[0], q: q ? Number(q) : 1, index };
    })
    .filter((entry) => entry.q > 0 && isLocale(entry.primary))
    .sort((a, b) => b.q - a.q || a.index - b.index);
  const best = ranked[0]?.primary;
  return isLocale(best) ? best : null;
}

/**
 * `Set-Cookie` value for a language. Not HttpOnly on purpose: it is a display preference, not a
 * secret, and the client writes it too. Set by PATCH /api/app/profile.
 */
export function localeCookie(locale: Locale): string {
  return `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax`;
}
