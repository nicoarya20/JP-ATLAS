/**
 * Starts the daily "Terlambat" job (`task-overdue.service.ts`): checked hourly, run once per
 * team-zone day, plus one check shortly after boot. The zone is read at every check, so a zone an
 * Admin changes applies from the next check on. Safe to start twice and safe to run twice in a day.
 */
import { isoDateIn } from '../metrics/dates';
import { getMetrics } from '../pm/metrics-env';
import { runOverdueTick } from './task-overdue.service';

const CHECK_INTERVAL_MS = 60 * 60_000;
/** Gives Postgres and the migrations time to settle before the first run touches the DB. */
const BOOT_DELAY_MS = 25_000;

type State = { started: boolean; lastDay: string | null; running: boolean };
const g = globalThis as typeof globalThis & { __simplePmOverdueCards?: State };
// The SSR bundle is a second copy of this module, so the run state lives on globalThis (CLAUDE.md).
g.__simplePmOverdueCards ??= { started: false, lastDay: null, running: false };
const state = g.__simplePmOverdueCards;

/** One check: runs the job when the team-zone day changed since the last successful run. */
export async function overdueCheck(now: Date = new Date()): Promise<boolean> {
  const day = isoDateIn(now, getMetrics().TIME_ZONE);
  if (state.running || state.lastDay === day) return false;
  state.running = true;
  try {
    const r = await runOverdueTick(now);
    // A failed run is retried at the next check instead of waiting for tomorrow.
    if (r.ok) state.lastDay = day;
    return r.ok;
  } finally {
    state.running = false;
  }
}

export function startOverdueCardScheduler(): void {
  if (state.started) return;
  state.started = true;
  const tick = () => void overdueCheck();
  setInterval(tick, CHECK_INTERVAL_MS).unref?.();
  setTimeout(tick, BOOT_DELAY_MS).unref?.();
}

/** Forgets the last run day; tests only, so one test's run does not hide the next one's. */
export function resetOverdueSchedulerForTest(): void {
  state.lastDay = null;
  state.running = false;
}
