/** Error page catalog (pure): maps whatever React Router hands the boundary to user-facing copy. */
import { isRouteErrorResponse } from 'react-router';
import { NAMESPACES } from '~/i18n/registry';
import { DEFAULT_LOCALE, type Locale } from '~/i18n/types';

export type ErrorKind =
  | 'not-found'
  | 'forbidden'
  | 'unauthorized'
  | 'server'
  | 'unavailable'
  | 'other';

export type ErrorInfo = {
  status: number;
  kind: ErrorKind;
  title: string;
  description: string;
  /** Short next step shown under the description. */
  hint: string;
  /** Developer detail (message/stack) — only rendered in development. */
  detail: string | null;
};

/** Copy of one kind in `locale`; the words live in the `common` dictionary (errorPage.kinds). */
function catalog(kind: ErrorKind, locale: Locale): Omit<ErrorInfo, 'status' | 'detail'> {
  return { kind, ...NAMESPACES.common[locale].errorPage.kinds[kind] };
}

export function kindForStatus(status: number): ErrorKind {
  if (status === 404) return 'not-found';
  if (status === 403) return 'forbidden';
  if (status === 401) return 'unauthorized';
  if (status === 503) return 'unavailable';
  if (status >= 500) return 'server';
  return 'other';
}

/** Normalize a thrown Response, Error, or unknown value into page copy. */
export function describeError(
  error: unknown,
  dev = false,
  locale: Locale = DEFAULT_LOCALE,
): ErrorInfo {
  if (isRouteErrorResponse(error)) {
    const status = error.status;
    const kind = kindForStatus(status);
    const fromServer = typeof error.data === 'string' && error.data.trim() ? error.data : null;
    return {
      ...catalog(kind, locale),
      status,
      description: kind === 'other' && fromServer ? fromServer : catalog(kind, locale).description,
      detail: dev ? fromServer || error.statusText || null : null,
    };
  }
  const detail =
    error instanceof Error ? `${error.message}${error.stack ? `\n${error.stack}` : ''}` : null;
  return { ...catalog('server', locale), status: 500, detail: dev ? detail : null };
}

/** Short, human-quotable reference for support ("ERR-3F9K2A"). */
export function errorReference(now = Date.now()): string {
  return `ERR-${now.toString(36).toUpperCase().slice(-6)}`;
}

export const ERROR_TITLE_SUFFIX = ' — Simple PM';
