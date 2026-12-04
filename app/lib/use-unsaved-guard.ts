/** Warns before leaving a form with unsaved changes (in-app navigation and tab close). */
import { modals } from '@mantine/modals';
import { useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { useBlocker } from 'react-router';
import { getActiveLocale, NAMESPACES } from '~/i18n';
import {
  type DirtyRegistry,
  DirtyRegistryContext,
  type LeaveGuard,
  useRecordLeaveGuard,
} from './record-leave-guard';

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
 * ONE `useBlocker` per tree: React Router honours only the last registered, so any other `useBlocker`
 * bypasses the leave guard. This is the one; under the recording provider pages only report `dirty`
 * (`useUnsavedGuard`), and the provider's `useAreaBlocker` blocks for all of them.
 */
export function useBlockerGuard(
  dirty: boolean,
  leave: LeaveGuard | null,
  /** Reads the unsaved state at the moment of navigating (a form may turn clean in the same flush). */
  readDirty: () => boolean = () => dirty,
) {
  const reader = useRef(readDirty);
  reader.current = readDirty;
  const blocker = useBlocker(
    ({ nextLocation }) => reader.current() || !!leave?.blocks(nextLocation),
  );
  const latest = useRef({ blocker, leave });
  latest.current = { blocker, leave };
  const asking = useRef(false);

  // A re-render while a question is open (the clock ticks) must not open a second one.
  useEffect(() => {
    if (blocker.state !== 'blocked' || asking.current) return;
    asking.current = true;
    const next = (go: boolean) => {
      const { blocker: b } = latest.current;
      const done = () => {
        asking.current = false;
      };
      if (b.state !== 'blocked') return done();
      if (!go) {
        done();
        b.reset();
      } else if (reader.current()) {
        // `asking` stays set until the discard question is answered: a second blocked navigation must not stack another.
        openDiscardConfirm({
          onDiscard: () => {
            done();
            latest.current.blocker.proceed?.();
          },
          onStay: () => {
            done();
            latest.current.blocker.reset?.();
          },
        });
      } else {
        done();
        b.proceed();
      }
    };
    const { leave: l } = latest.current;
    if (l?.active && l.blocks(blocker.location)) {
      l.confirmLeave('navigate')
        .then(next)
        .catch(() => next(false));
    } else next(true);
  }, [blocker]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}

/**
 * Warns before leaving a form with unsaved changes. Inside the recording provider the form only
 * reports to the registry; elsewhere (or with an explicit `guard`) it blocks by itself.
 */
export function useUnsavedGuard(dirty: boolean, guard?: LeaveGuard | null) {
  const registry = useContext(DirtyRegistryContext);
  const inContext = useRecordLeaveGuard();
  const shared = registry !== null && guard === undefined;
  const id = useId();
  useEffect(() => {
    if (!shared) return;
    registry.report(id, dirty);
    return () => registry.report(id, false);
  }, [shared, registry, id, dirty]);
  // biome-ignore lint/correctness/useHookAtTopLevel: `shared` never changes for a mounted component (the provider sits above the page), so the hook order is stable.
  if (!shared) useBlockerGuard(dirty, guard === undefined ? inContext : guard);
}

/** The area's blocker: the recording leave guard plus every form that reported unsaved changes. */
export function useAreaBlocker(leave: LeaveGuard | null): DirtyRegistry {
  // The ref is updated the moment a form reports, so a navigation in the same flush sees it; the
  // state only re-renders for the tab-close warning.
  const dirtyIds = useRef(new Set<string>());
  const [anyDirty, setAnyDirty] = useState(false);
  const readDirty = useCallback(() => dirtyIds.current.size > 0, []);
  const registry = useRef<DirtyRegistry>({
    report(id, dirty) {
      if (dirty) dirtyIds.current.add(id);
      else dirtyIds.current.delete(id);
      setAnyDirty(dirtyIds.current.size > 0);
    },
  });
  useBlockerGuard(anyDirty, leave, readDirty);
  return registry.current;
}
