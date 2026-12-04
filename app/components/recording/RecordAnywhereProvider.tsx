/**
 * Keeps the one live recording of this tab alive across /app: holds the controller, the dialog state
 * and the clock, renders the dialog (the layout renders the dock inside the page frame, so its phone spacer ends the scrolling content), and hands the rest of the app the context.
 */
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useNavigate } from 'react-router';
import { LiveRecordingModal } from '~/components/events/LiveRecordingModal';
import {
  type PendingInsert,
  readPending,
  writePending,
} from '~/components/events/live-recording.session';
import { useLiveWakeLock } from '~/components/events/useLiveWakeLock';
import { notify } from '~/components/ui/notify';
import { useT } from '~/i18n';
import { eventNotesHref } from '~/lib/events-outcomes-api';
import { describeApiError } from '~/lib/http';
import { DirtyRegistryContext } from '~/lib/record-leave-guard';
import { useAreaBlocker } from '~/lib/use-unsaved-guard';
import { createLiveController, type LiveControllerCallbacks } from './live-session.controller';
import {
  holdsSession,
  isLiveActive,
  type RecordAnywhere,
  RecordAnywhereContext,
  RecordLeaveGuardContext,
  type RecordTarget,
} from './record-anywhere.context';
import { useRecordGuards } from './useRecordGuards';
import { useTranscriptWatch } from './useTranscriptWatch';

const MS_PER_SECOND = 1000;

export function RecordAnywhereProvider({ children }: { children: ReactNode }) {
  const L = useT('eventRecordingLive');
  const navigate = useNavigate();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pending, setPending] = useState<Record<string, PendingInsert>>({});
  const [elapsedMs, setElapsedMs] = useState(0);
  const latest = useRef({ L, navigate, dialogOpen });
  latest.current = { L, navigate, dialogOpen };

  const [controller] = useState(() => {
    const callbacks: LiveControllerCallbacks = {
      onFinished(target, source, maxReached) {
        const { L: C, navigate: go, dialogOpen: shown } = latest.current;
        writePending(target.eventId, { sourceId: source.id, at: Date.now(), title: target.title });
        setPending(readPending());
        if (maxReached) notify.error(C.title, C.recording.maxReached);
        if (!shown) {
          notify.action(C.finished.message, C.finished.open, () =>
            go(eventNotesHref(target.eventId)),
          );
        }
      },
      onDiscarded: () => notify.success(latest.current.L.cancelled),
      onDiscardFailed: (_target, err) =>
        notify.error(latest.current.L.cancelFailed, describeApiError(err)),
    };
    return createLiveController(callbacks);
  });
  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  const recording = snapshot.phase.kind === 'recording';
  const screen = useLiveWakeLock(recording);
  const { acquire, release, resetHidden } = screen;

  // The remembered inserts live in browser storage: read after mount, never during SSR.
  useEffect(() => setPending(readPending()), []);

  // The clock: once a second while recording, once per phase change otherwise (pause, stop, discard).
  // biome-ignore lint/correctness/useExhaustiveDependencies: the phase is the trigger, not a value read inside.
  useEffect(() => {
    setElapsedMs(controller.elapsedMs());
    if (!recording) return;
    const tick = setInterval(() => setElapsedMs(controller.elapsedMs()), MS_PER_SECOND);
    return () => clearInterval(tick);
  }, [controller, recording, snapshot.phase.kind]);

  // The screen stays on only while recording; paused or finished, the lock goes back.
  useEffect(() => {
    if (!recording) return;
    resetHidden();
    void acquire();
    return release;
  }, [recording, acquire, release, resetHidden]);

  // Leaving /app or closing the tab mid-meeting: keep the blobs and the meta, so reopening can finish.
  useEffect(() => () => controller.abandon(), [controller]);

  const expand = useCallback(() => setDialogOpen(true), []);
  const minimize = useCallback(() => {
    setDialogOpen(false);
    if (!holdsSession(controller.getSnapshot().phase)) controller.reset();
  }, [controller]);
  const clearPending = useCallback((eventId: string) => {
    writePending(eventId, null);
    setPending(readPending());
  }, []);
  const open = useCallback(
    (target: RecordTarget) => {
      const s = controller.getSnapshot();
      const other = s.target && s.target.eventId !== target.eventId;
      if (other && holdsSession(s.phase)) return;
      if (!holdsSession(s.phase)) controller.checkRemembered(target);
      setDialogOpen(true);
    },
    [controller],
  );

  const value = useMemo<RecordAnywhere>(
    () => ({
      controller,
      snapshot,
      elapsedMs,
      active: isLiveActive(snapshot.phase),
      dialogOpen,
      wakeLockOk: screen.wakeLockOk,
      wasHidden: screen.wasHidden,
      open,
      expand,
      minimize,
      pending,
      clearPending,
    }),
    [
      controller,
      snapshot,
      elapsedMs,
      dialogOpen,
      screen.wakeLockOk,
      screen.wasHidden,
      open,
      expand,
      minimize,
      pending,
      clearPending,
    ],
  );

  const guard = useRecordGuards(value);
  // The area's one blocker: the recording question plus every form that reports unsaved changes.
  const dirtyRegistry = useAreaBlocker(guard);
  useTranscriptWatch(pending, value.clearPending, snapshot.target?.title ?? L.title);

  return (
    <RecordAnywhereContext.Provider value={value}>
      <RecordLeaveGuardContext.Provider value={guard}>
        <DirtyRegistryContext.Provider value={dirtyRegistry}>
          {children}
        </DirtyRegistryContext.Provider>
        <LiveRecordingModal />
      </RecordLeaveGuardContext.Provider>
    </RecordAnywhereContext.Provider>
  );
}
