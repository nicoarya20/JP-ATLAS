import { Button, Group, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { METRICS } from '@server/metrics/config';
import { createElement, type ReactElement, type ReactNode } from 'react';
import { getActiveLocale, NAMESPACES } from '~/i18n';
import { ApiError, describeApiError } from '~/lib/http';

// Mantine's polymorphic components reject plain props in a typed `createElement`; this file is .ts, not JSX.
const h = createElement as (
  type: unknown,
  props: Record<string, unknown> | null,
  ...kids: ReactNode[]
) => ReactElement;

export const SUCCESS_SECONDS = 5;
/** Indonesian source text, kept as constants for callers and tests; at runtime the active language wins. */
export const UNDO_LABEL = NAMESPACES.common.id.undo;
export const FALLBACK_ERROR = NAMESPACES.errors.id.generic;
export const ERROR_SECONDS = 8;

const ms = (seconds: number) => seconds * 1000;
// A counter instead of crypto.randomUUID(): that API is missing on plain-http origins.
let undoSeq = 0;

/** A client-side `Error` keeps its own message (set by the caller); an API failure is described in the active language. */
function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return describeApiError(err);
  return err instanceof Error ? err.message : NAMESPACES.errors[getActiveLocale()].generic;
}

/** Toast helpers with fixed durations: success 5 s, error 8 s, undo for the metrics undo window. */
export const notify = {
  /** Short confirmation that an action went through. */
  success(message: string) {
    notifications.show({ color: 'ok', message, autoClose: ms(SUCCESS_SECONDS) });
  },
  /** Stays longer than success so the reader can act on the message. */
  error(title: string, message: string) {
    notifications.show({ color: 'danger', title, message, autoClose: ms(ERROR_SECONDS) });
  },
  /** Error toast for a caught failure: the Error's message when there is one, else a generic retry hint. */
  fail(title: string, err: unknown) {
    notify.error(title, errorMessage(err));
  },
  /** A toast with one button; `onClick` runs after the toast is hidden. Stays for `seconds` (default the error time). */
  action(
    message: string,
    label: string,
    onClick: () => void,
    color = 'ok',
    seconds = ERROR_SECONDS,
  ) {
    const id = `action-${++undoSeq}`;
    notifications.show({
      id,
      color,
      autoClose: ms(seconds),
      message: h(
        Group,
        { justify: 'space-between', gap: 'xs' },
        h(Text, { size: 'sm' }, message),
        h(
          Button,
          {
            size: 'xs',
            variant: 'light',
            onClick: () => {
              notifications.hide(id);
              onClick();
            },
          },
          label,
        ),
      ),
    });
  },
  /**
   * Confirmation with an "Urungkan" button, available for `UNDO_WINDOW_SECONDS` (T1 undo, no dialog).
   * `label` renames the button where the screen has its own word for it ("Kembalikan").
   */
  undo(
    message: string,
    onUndo: () => void,
    label: string = NAMESPACES.common[getActiveLocale()].undo,
  ) {
    notify.action(message, label, onUndo, 'ok', METRICS.UNDO_WINDOW_SECONDS);
  },
};
