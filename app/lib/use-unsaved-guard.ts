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
export function useBlockerGuard(dirty: boolean, leave: LeaveGuard | null) {
  const blocker = useBlocker(({ nextLocation }) => dirty || !!leave?.blocks(nextLocation));
  const latest = useRef({ blocker, dirty, leave });
  latest.current = { blocker, dirty, leave };
  const asking = useRef(false);

  // A re-render while a question is open (the clock ticks) must not open a second one.
  useEffect(() => {
    if (blocker.state !== 'blocked' || asking.current) return;
    asking.current = true;
    const next = (go: boolean) => {
      asking.current = false;
      const { blocker: b, dirty: d } = latest.current;
      if (b.state !== 'blocked') return;
      if (!go) b.reset();
      else if (d) openDiscardConfirm({ onDiscard: () => b.proceed(), onStay: () => b.reset() });
      else b.proceed();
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
  const [dirtyIds, setDirtyIds] = useState<ReadonlySet<string>>(new Set());
  const report = useCallback((id: string, dirty: boolean) => {
    setDirtyIds((prev) => {
      if (prev.has(id) === dirty) return prev;
      const next = new Set(prev);
      if (dirty) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  useBlockerGuard(dirtyIds.size > 0, leave);
  const registry = useRef<DirtyRegistry>({ report });
  return registry.current;
}
