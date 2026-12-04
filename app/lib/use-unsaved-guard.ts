/** Warns before leaving a form with unsaved changes (in-app navigation and tab close). */
import { modals } from '@mantine/modals';
import { useEffect } from 'react';
import { useBlocker } from 'react-router';
import {
  type LeaveGuard,
  useRecordLeaveGuard,
} from '~/components/recording/record-anywhere.context';
import { getActiveLocale, NAMESPACES } from '~/i18n';

// Indonesian source text for callers and tests; the dialog itself shows the active language.
export const DISCARD_TITLE = NAMESPACES.common.id.unsaved.title;
export const DISCARD_BODY = NAMESPACES.common.id.unsaved.body;
export const DISCARD_LABEL = NAMESPACES.common.id.unsaved.discard;
export const STAY_LABEL = NAMESPACES.common.id.unsaved.stay;

/** Opens the discard dialog; exactly one of `onDiscard`/`onStay` runs, whichever way the dialog closes. */
export function openDiscardConfirm(handlers: { onDiscard: () => void; onStay: () => void }) {
  const t = NAMESPACES.common[getActiveLocale()].unsaved;
  let decided = false;
  const decide = (discard: boolean) => {
    if (decided) return;
    decided = true;
    if (discard) handlers.onDiscard();
    else handlers.onStay();
  };
  modals.openConfirmModal({
    title: t.title,
    children: t.body,
    labels: { confirm: t.discard, cancel: t.stay },
    confirmProps: { color: 'danger' },
    onConfirm: () => decide(true),
    onCancel: () => decide(false),
    // Escape / the close button / a click outside also mean "stay"; `decided` ignores the close after a confirm.
    onClose: () => decide(false),
  });
}

/**
 * Blocks navigation while `dirty` is true or the recording leave guard says the target leaves /app,
 * and asks first: the recording question, then the discard question if the form is dirty. Also arms the
 * browser's own tab-close prompt for a dirty form.
 *
 * ONE `useBlocker` serves both: React Router honours only the last blocker, so any other `useBlocker`
 * in the tree bypasses the leave guard. `guard` defaults to the one in context; the provider that
 * publishes it passes it explicitly (it sits above its own context).
 */
export function useUnsavedGuard(dirty: boolean, guard?: LeaveGuard | null) {
  const inContext = useRecordLeaveGuard();
  const leave = guard === undefined ? inContext : guard;
  const blocker = useBlocker(({ nextLocation }) => dirty || !!leave?.blocks(nextLocation));

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    let cancelled = false;
    const afterRecording = () => {
      if (dirty)
        openDiscardConfirm({ onDiscard: () => blocker.proceed(), onStay: () => blocker.reset() });
      else blocker.proceed();
    };
    if (leave?.active && leave.blocks(blocker.location)) {
      leave
        .confirmLeave('navigate')
        .then((ok) => {
          if (cancelled) return;
          if (ok) afterRecording();
          else blocker.reset();
        })
        .catch(() => blocker.reset());
    } else afterRecording();
    return () => {
      cancelled = true;
    };
  }, [blocker, dirty, leave]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}
