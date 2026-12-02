/** Maps an API error `code` to the active language. Pure; the caller passes the language. */
import { NAMESPACES } from './registry';
import type { Locale } from './types';

/**
 * The text for an API failure. Indonesian keeps the server's own message word for word (handlers
 * write specific sentences); English prefers the catalog line for the code, because the server
 * message is Indonesian. A code the catalog does not know falls back to the server message.
 */
export function errorText(locale: Locale, code: string | undefined, fallback: string): string {
  if (locale === 'id') return fallback;
  const pm = NAMESPACES.errors.en.pm as Record<string, string>;
  return (code && Object.hasOwn(pm, code) ? pm[code] : undefined) ?? fallback;
}
