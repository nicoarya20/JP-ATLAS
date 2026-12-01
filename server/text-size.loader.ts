/** Server-only text size resolution for the root loader: cookie first, then the signed-in profile. */
import type { TextSize } from './pm/enums';
import { loadProfilePrefs } from './profile-prefs.loader';
import { DEFAULT_TEXT_SIZE, isTextSize, readTextSizeCookie } from './text-size';

/**
 * Cookie wins. Without one (first visit on a device) a signed-in user gets `profile.text_size`;
 * anonymous requests never touch the DB. Soft-fails to 'normal': a preference must not break SSR.
 */
export async function resolveTextSize(request: Request): Promise<TextSize> {
  const fromCookie = readTextSizeCookie(request);
  if (fromCookie) return fromCookie;
  const { prefs } = await loadProfilePrefs(request);
  return isTextSize(prefs?.textSize) ? prefs.textSize : DEFAULT_TEXT_SIZE;
}
