/**
 * Deciding how an event sub-page (edit, notes) goes back to the event detail. When the user came
 * from the detail, one step back in history is the detail itself, so we pop instead of pushing a
 * second detail entry. On a direct visit or a refresh we replace the sub-page with the detail.
 */

/** Navigation state the detail passes when it opens a sub-page. */
export const FROM_EVENT_DETAIL = { fromEventDetail: true } as const;

export type EventReturn = 'pop' | 'replace';

/** True when `location.state` says this sub-page was opened from the event detail. */
export function cameFromEventDetail(locationState: unknown): boolean {
  return (
    typeof locationState === 'object' &&
    locationState !== null &&
    (locationState as { fromEventDetail?: unknown }).fromEventDetail === true
  );
}

/** True when React Router's history entry index shows an earlier in-app entry to go back to. */
function hasEarlierEntry(historyState: unknown): boolean {
  const idx = (historyState as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' && idx > 0;
}

/** "pop" when the previous entry is the detail we came from, otherwise "replace" with the detail. */
export function decideEventReturn(locationState: unknown, historyState: unknown): EventReturn {
  return cameFromEventDetail(locationState) && hasEarlierEntry(historyState) ? 'pop' : 'replace';
}

/** Whether a click is a plain left-click that the app may handle (not new-tab or modified). */
export function isPlainLeftClick(e: {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): boolean {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}
