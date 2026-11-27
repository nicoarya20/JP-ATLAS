/**
 * Leaving the task forms (T-05): go back to the history entry the form was opened from, so "←
 * Kembali" afterwards does not land on the form again, or replace the form when there is no
 * in-app history (direct visit, new tab).
 */
import { type MouseEvent, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { hasInternalHistory } from '~/components/ui/BackLink';

/** Location state the "Ubah tugas" link sets, so the edit form knows the entry before it is the task. */
export const FROM_TASK_STATE = { fromTask: true } as const;

/** True when the page was opened through a link carrying `FROM_TASK_STATE`. */
export function cameFromTask(locationState: unknown): boolean {
  return (locationState as { fromTask?: unknown } | null)?.fromTask === true;
}

export type LeaveStep = { kind: 'back' } | { kind: 'replace'; to: string };

/**
 * Back one entry when there is in-app history and the entry before is the place to return to
 * (`previousIsTarget`), else replace the form with `to`. Never a push: the form must not stay behind.
 */
export function leaveStep(historyState: unknown, to: string, previousIsTarget = true): LeaveStep {
  return previousIsTarget && hasInternalHistory(historyState)
    ? { kind: 'back' }
    : { kind: 'replace', to };
}

/** `leave(to, previousIsTarget?)` applies `leaveStep` with the browser's history state at call time. */
export function useLeaveForm() {
  const navigate = useNavigate();
  return useCallback(
    (to: string, previousIsTarget = true) => {
      const step = leaveStep(window.history.state, to, previousIsTarget);
      if (step.kind === 'back') navigate(-1);
      else navigate(step.to, { replace: true });
    },
    [navigate],
  );
}

/** Click handler for a "Batal" link to `to`: leaves the form the same way, new-tab clicks pass through. */
export function useLeaveClick(to: string) {
  const leave = useLeaveForm();
  return useCallback(
    (e: MouseEvent<HTMLElement>) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      leave(to);
    },
    [leave, to],
  );
}
