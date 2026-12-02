/** Turns a Better Auth client error into text for the user, in the language of the page. */
import { getActiveLocale, NAMESPACES } from '~/i18n';

type AuthError = { message?: string | null; code?: string | null };

const NOT_FRESH_CODE = 'SESSION_NOT_FRESH';
const NOT_FRESH_MESSAGE = /session is not fresh/i;

/**
 * Better Auth answers a sensitive action on an old sign-in with "Session is not fresh"; that is
 * shown as a translated hint to sign in again. Any other error keeps the server's message, or
 * `fallback` when it sent none.
 */
export function authErrorText(error: AuthError, fallback: string): string {
  if (error.code === NOT_FRESH_CODE || NOT_FRESH_MESSAGE.test(error.message ?? '')) {
    return NAMESPACES.security[getActiveLocale()].common.sessionNotFresh;
  }
  return error.message ?? fallback;
}
