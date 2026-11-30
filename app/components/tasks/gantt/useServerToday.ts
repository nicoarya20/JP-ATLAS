/**
 * "Today" for the task timeline, as the server saw it: the `today` the enclosing task route's loader
 * returns (team zone, `requestClock`), so the "today" line agrees with the server's "Terlambat"
 * labels and never depends on the browser clock. Null when the route sends none (no line drawn).
 */
import type { IsoDate } from '@server/metrics/dates';
import { useLoaderData } from 'react-router';
import { isIso } from '~/components/projects/gantt-dates';

/** The loader field both task routes (`/app/tasks`, a project's Tugas tab) add for this view. */
export type ServerTodayData = { today?: unknown };

export function useServerToday(): IsoDate | null {
  const today = useLoaderData<ServerTodayData | undefined>()?.today;
  return typeof today === 'string' && isIso(today) ? today : null;
}
