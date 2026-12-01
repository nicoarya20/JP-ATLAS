/** Server-only language resolution for the root loader. */
import {
  DEFAULT_LOCALE,
  isLocale,
  type Locale,
  parseAcceptLanguage,
  readLocaleCookie,
} from './locale';
import { loadProfilePrefs } from './profile-prefs.loader';

/**
 * Signed in: the profile wins (language is an account preference that follows the user to every
 * device), then the cookie, then 'id'. Logged out: cookie, then the browser's Accept-Language, then
 * 'id'. Soft-fails to the cookie or 'id': a preference must not break SSR.
 */
export async function resolveLocale(request: Request): Promise<Locale> {
  const fromCookie = readLocaleCookie(request);
  const { signedIn, prefs } = await loadProfilePrefs(request);
  if (!signedIn) {
    return (
      fromCookie ?? parseAcceptLanguage(request.headers.get('accept-language')) ?? DEFAULT_LOCALE
    );
  }
  return isLocale(prefs?.locale) ? prefs.locale : (fromCookie ?? DEFAULT_LOCALE);
}
