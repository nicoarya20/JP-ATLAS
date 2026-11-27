/**
 * The daily "Terlambat" job (H-C10, P10 §L4-14). `runOverdueTick(now)` is the whole job and takes
 * "now" as an argument, so a test can walk a task across midnight without waiting:
 *
 * 1. close the cards that no longer hold (done, canceled, trashed, due date moved, reassigned);
 * 2. close yesterday's still-open cards as `superseded`;
 * 3. write today's card for every late task, page by page.
 *
 * Safe to run twice on one day and on two instances at once: today's card key is unique per
 * recipient, so the second run writes nothing. The day is the team zone's, read at each run.
 */
import { db } from '../db';
import { logger } from '../logger';
import { isoDateIn } from '../metrics/dates';
import type { IsoDate } from '../metrics/types';
import {
  emitTaskOverdue,
  settleOverdueCards,
  supersedeOverdueCards,
} from '../notification/emit.overdue';
import { notify } from '../notification/notification.notify';
import { getMetrics } from '../pm/metrics-env';
import type { Executor } from '../pm/tx';
import { OVERDUE_PAGE_SIZE, selectOverdueTasks } from './task-overdue.query';

/** What the tick needs from the outside; tests hand in a counting `notify` or a fixed page size. */
export type OverdueDeps = { exec: Executor; notify: typeof notify; pageSize: number };

export type OverdueTickResult = {
  /** The team-zone day the tick ran for. */
  day: IsoDate;
  /** Cards closed because their task is no longer late for its recipient. */
  closed: number;
  /** Earlier days' cards replaced by today's. */
  superseded: number;
  /** New cards written today. */
  sent: number;
  /** Late tasks whose card already existed today (a second run). */
  repeated: number;
  /** False when a step failed; the next run starts over, which the keys make harmless. */
  ok: boolean;
};

const DEFAULT_DEPS: OverdueDeps = { exec: db, notify, pageSize: OVERDUE_PAGE_SIZE };

/** One pass of the job at `now`. Never throws: a failure is logged (error object only) and reported as `ok: false`. */
export async function runOverdueTick(
  now: Date,
  deps: Partial<OverdueDeps> = {},
): Promise<OverdueTickResult> {
  const { exec, notify: send, pageSize } = { ...DEFAULT_DEPS, ...deps };
  const day = isoDateIn(now, getMetrics().TIME_ZONE);
  const result: OverdueTickResult = {
    day,
    closed: 0,
    superseded: 0,
    sent: 0,
    repeated: 0,
    ok: true,
  };
  try {
    result.closed = await settleOverdueCards(exec, day, now);
    result.superseded = await supersedeOverdueCards(exec, day, now);
    let after: string | null = null;
    for (;;) {
      const page = await selectOverdueTasks(day, after, pageSize, exec);
      for (const t of page) {
        const r = await emitTaskOverdue(exec, t, day, now, send);
        result.sent += r.inserted;
        result.repeated += r.bundled;
      }
      const last = page.at(-1);
      if (!last || page.length < pageSize) break;
      after = last.id;
    }
  } catch (err) {
    logger.warn({ err, day }, 'overdue task cards failed');
    result.ok = false;
  }
  if (result.sent > 0 || result.closed > 0 || !result.ok) {
    // Counts only: no task title, no person (R12).
    logger.info(result, 'overdue task cards ticked');
  }
  return result;
}
