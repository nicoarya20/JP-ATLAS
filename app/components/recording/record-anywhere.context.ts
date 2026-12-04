/**
 * What the one live recording of this tab shows the rest of /app: the controller, its snapshot, the
 * dialog state and the leave guard. The provider (`RecordAnywhereProvider`) fills both contexts.
 */
import { createContext, useContext } from 'react';
import type { LivePhase, PendingInsert } from '~/components/events/live-recording.session';
import type { LiveController, RecordSnapshot, RecordTarget } from './live-session.controller';

export type { LiveController, PendingInsert, RecordSnapshot, RecordTarget };

const SESSION_FREE: ReadonlySet<LivePhase['kind']> = new Set([
  'consent',
  'processing',
  'resume',
  'orphan',
  'denied',
  'unsupported',
]);
/** True while this tab holds a session (microphone asked, recording, sending, or needing a fix). */
export const holdsSession = (phase: LivePhase) => !SESSION_FREE.has(phase.kind);
/** True while leaving the page would cut the meeting: recording, paused, sending or halted. */
export const isLiveActive = (phase: LivePhase) =>
  phase.kind === 'recording' ||
  phase.kind === 'paused' ||
  phase.kind === 'sending' ||
  phase.kind === 'halted';

/** Stops a recording from being lost by leaving: navigation out of /app and sign-out ask first. */
export type LeaveGuard = {
  /** A recording (or its sending) is running, so leaving needs the question. */
  active: boolean;
  /** True when going to `next` would end the page that keeps the recording alive. */
  blocks(next: { pathname: string }): boolean;
  /** Asks to stop and send; true when the session finished cleanly and leaving is safe. */
  confirmLeave(kind: 'navigate' | 'signOut'): Promise<boolean>;
};

export type RecordAnywhere = {
  controller: LiveController;
  snapshot: RecordSnapshot;
  /** Recorded time in ms, refreshed once a second while recording. */
  elapsedMs: number;
  /** Mic session in progress here (recording, paused, sending or needing a fix). */
  active: boolean;
  dialogOpen: boolean;
  wakeLockOk: boolean;
  wasHidden: boolean;
  /** Opens the dialog for the event; ignored while another event's session is active. */
  open(target: RecordTarget): void;
  /** Shows the dialog of the running session. */
  expand(): void;
  /** Hides the dialog; the session keeps running. Without a session it also forgets the target. */
  minimize(): void;
  /** Pending transcript inserts by event id. */
  pending: Readonly<Record<string, PendingInsert>>;
  clearPending(eventId: string): void;
};

export const RecordAnywhereContext = createContext<RecordAnywhere | null>(null);
export const RecordLeaveGuardContext = createContext<LeaveGuard | null>(null);

/** The recording of this tab; throws outside `RecordAnywhereProvider`. */
export function useRecordAnywhere(): RecordAnywhere {
  const ctx = useContext(RecordAnywhereContext);
  if (!ctx) throw new Error('useRecordAnywhere needs <RecordAnywhereProvider> above it');
  return ctx;
}

/** The leave guard of the recording, or null outside the provider (areas without recording). */
export function useRecordLeaveGuard(): LeaveGuard | null {
  return useContext(RecordLeaveGuardContext);
}
