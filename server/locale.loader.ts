/** Server-only language resolution for the root loader: cookie, then profile, then Accept-Language (logged out only). */
import { eq } from 'drizzle-orm';
import { auth } from './auth';
import { db } from './db';
import { profile } from './db/schema';
import { hadSessionCookie } from './guard';
import {
  DEFAULT_LOCALE,
  isLocale,
  type Locale,
  parseAcceptLanguage,
  readLocaleCookie,
} from './locale';
import { processLog } from './ssr-log';

/**
 * Cookie wins. Without one a signed-in user gets `profile.locale`; a visitor without a session follows
 * the browser's Accept-Language. Soft-fails to 'id': a preference must not break SSR.
 */
export async function resolveLocale(request: Request): Promise<Locale> {
  const fromCookie = readLocaleCookie(request);
  if (fromCookie) return fromCookie;
  if (!hadSessionCookie(request)) {
    return parseAcceptLanguage(request.headers.get('accept-language')) ?? DEFAULT_LOCALE;
  }
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session)
      return parseAcceptLanguage(request.headers.get('accept-language')) ?? DEFAULT_LOCALE;
    const [row] = await db
      .select({ locale: profile.locale })
      .from(profile)
      .where(eq(profile.userId, session.user.id))
      .limit(1);
    return isLocale(row?.locale) ? row.locale : DEFAULT_LOCALE;
  } catch (e) {
    // Only the error class is logged: driver messages can echo query parameters (user id).
    processLog('warn', { err: e instanceof Error ? e.name : 'unknown' }, 'locale lookup failed');
    return DEFAULT_LOCALE;
  }
}
