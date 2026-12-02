/** The language of one API request: the caller's profile, then the `mk-locale` cookie, then Indonesian. */
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { profile } from '../db/schema';
import { DEFAULT_LOCALE, isLocale, type Locale, readLocaleCookie } from '../locale';
import { processLog } from '../ssr-log';

/**
 * One cheap primary-key read of `profile.locale`. Soft-fails to the cookie/default: a missing
 * preference must never turn a working request into an error.
 */
export async function requestLocale(request: Request, userId: string): Promise<Locale> {
  const fallback = readLocaleCookie(request) ?? DEFAULT_LOCALE;
  try {
    const [row] = await db
      .select({ locale: profile.locale })
      .from(profile)
      .where(eq(profile.userId, userId))
      .limit(1);
    return isLocale(row?.locale) ? row.locale : fallback;
  } catch (e) {
    processLog(
      'warn',
      { err: e instanceof Error ? e.name : 'unknown' },
      'request locale lookup failed',
    );
    return fallback;
  }
}

/** Memoised per request, so several handlers and services asking in one call share one query. */
export function localeGetter(request: Request, userId: string): () => Promise<Locale> {
  let hit: Promise<Locale> | undefined;
  return () => {
    hit ??= requestLocale(request, userId);
    return hit;
  };
}
