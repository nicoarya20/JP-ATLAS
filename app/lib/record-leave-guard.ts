/**
 * What the pages of /app share with the live recording: the leave guard (navigation out of /app and
 * sign-out ask first) and the registry through which forms report unsaved changes, so the area keeps
 * exactly one router blocker (React Router honours only the last registered one).
 */
import { createContext, useContext } from 'react';

/** Stops a recording from being lost by leaving: navigation out of /app and sign-out ask first. */
export type LeaveGuard = {
  /** A recording (or its sending) is running, so leaving needs the question. */
  active: boolean;
  /** True when going to `next` would end the page that keeps the recording alive. */
  blocks(next: { pathname: string }): boolean;
  /** Asks to stop and send; true when the session finished cleanly and leaving is safe. */
  confirmLeave(kind: 'navigate' | 'signOut'): Promise<boolean>;
};

/** Forms report whether they hold unsaved changes; the area's one blocker reads the total. */
export type DirtyRegistry = { report(id: string, dirty: boolean): void };

export const RecordLeaveGuardContext = createContext<LeaveGuard | null>(null);
export const DirtyRegistryContext = createContext<DirtyRegistry | null>(null);

/** The leave guard of the recording, or null outside the provider (areas without recording). */
export function useRecordLeaveGuard(): LeaveGuard | null {
  return useContext(RecordLeaveGuardContext);
}
