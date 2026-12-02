/**
 * Error codes of the deadline and condition-override writes (S5a-03). They live here, not in
 * `pm/errors.ts`, so this slice adds no lines to the shared catalog other S5a slices also edit.
 * Pure and browser-safe; every message says what to do next, in the language of the request.
 */
import { NAMESPACES } from '../../app/i18n/registry';
import { DEFAULT_LOCALE, type Locale } from '../locale';

/** The Indonesian texts; the same dictionary holds the English ones (see `deadlineError`). */
export const DEADLINE_ERRORS = NAMESPACES.projectParts.id.deadlineServer;

export type DeadlineCode = keyof typeof DEADLINE_ERRORS;

/** Every code above answers 422: the request is well formed but the project's state refuses it. */
export const DEADLINE_HTTP = 422;

export function isDeadlineCode(code: string): code is DeadlineCode {
  return code in DEADLINE_ERRORS;
}

/** The message of a deadline code in `locale`. */
export function deadlineError(code: DeadlineCode, locale: Locale = DEFAULT_LOCALE): string {
  return NAMESPACES.projectParts[locale].deadlineServer[code];
}
