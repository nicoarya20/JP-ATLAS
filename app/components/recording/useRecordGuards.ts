/**
 * What keeps a live recording from being lost: the tab-close warning, a "● Recording" tab title,
 * the dialog minimizing when the page changes, and the leave guard (navigation out of /app, sign-out).
 * Called once by `RecordAnywhereProvider`, inside the router.
 */
import { modals } from '@mantine/modals';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router';
import { useT } from '~/i18n';
import type { LeaveGuard, RecordAnywhere } from './record-anywhere.context';

/** Pages that keep the recording alive: the area the provider lives in. */
const APP_PREFIX = '/app';

const insideApp = (pathname: string) =>
  pathname === APP_PREFIX || pathname.startsWith(`${APP_PREFIX}/`);

type Input = Pick<
  RecordAnywhere,
  'controller' | 'active' | 'dialogOpen' | 'elapsedMs' | 'expand' | 'minimize'
>;

/** Wires the guards and returns the leave guard for the provider to publish. */
export function useRecordGuards(rec: Input): LeaveGuard {
  const C = useT('eventRecordingLive');
  const { pathname } = useLocation();
  const { controller, active, dialogOpen, elapsedMs, expand, minimize } = rec;
  const prefix = C.tabPrefix;

  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [active]);

  // React Router rewrites the title on each navigation, so the mark is applied again every tick.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `elapsedMs` and `pathname` are the re-apply triggers.
  useEffect(() => {
    if (active && !document.title.startsWith(prefix)) document.title = `${prefix}${document.title}`;
  }, [active, elapsedMs, pathname, prefix]);
  useEffect(() => {
    if (!active) return;
    return () => {
      if (document.title.startsWith(prefix)) document.title = document.title.slice(prefix.length);
    };
  }, [active, prefix]);

  // A page change tucks the dialog away (no session: it just closes); the session keeps running.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (dialogOpen) minimize();
  }, [pathname, dialogOpen, minimize]);

  const blocks = useCallback(
    (next: { pathname: string }) => active && !insideApp(next.pathname),
    [active],
  );

  // Read through a ref so the guard keeps one identity while the clock ticks and copy objects change.
  const latest = useRef({ C, expand });
  latest.current = { C, expand };
  const confirmLeave = useCallback(
    (kind: 'navigate' | 'signOut') =>
      new Promise<boolean>((resolve) => {
        let decided = false;
        let confirmed = false;
        const decide = (go: boolean) => {
          if (decided) return;
          decided = true;
          resolve(go);
        };
        const { C, expand } = latest.current;
        modals.openConfirmModal({
          title: C.leave.title,
          children: kind === 'signOut' ? C.leave.bodySignOut : C.leave.body,
          labels: { confirm: C.leave.confirm, cancel: C.leave.cancel },
          confirmProps: { color: 'danger' },
          onConfirm: () => {
            confirmed = true;
            // finishNow resolves once sending ends; anything but a clean finish reopens the dialog.
            controller
              .finishNow()
              .then((clean) => {
                if (!clean) expand();
                decide(clean);
              })
              .catch(() => {
                expand();
                decide(false);
              });
          },
          // Escape / X / outside click / Keep recording all mean "stay"; ignored once confirmed.
          onCancel: () => !confirmed && decide(false),
          onClose: () => !confirmed && decide(false),
        });
      }),
    [controller],
  );

  return useMemo(() => ({ active, blocks, confirmLeave }), [active, blocks, confirmLeave]);
}
