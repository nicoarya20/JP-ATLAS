/**
 * Daily start of the assistant retention purge: checked hourly, run at most once per calendar
 * day (UTC), plus one run shortly after boot. Idempotent, like the other schedulers.
 */
import { logger } from '../logger';
import { purgeExpiredConversations } from './assistant.retention';

const CHECK_INTERVAL_MS = 60 * 60_000;
/** Gives Postgres and the migrations time to settle before the first run touches the DB. */
const BOOT_DELAY_MS = 30_000;

type State = { started: boolean; lastRunDay: string; timers: ReturnType<typeof setInterval>[] };
const g = globalThis as typeof globalThis & { __simplePmAssistantRetention?: State };
// The SSR bundle is a second copy of this module, so the run state lives on globalThis (CLAUDE.md).
g.__simplePmAssistantRetention ??= { started: false, lastRunDay: '', timers: [] };
const state = g.__simplePmAssistantRetention;

/** Runs the purge unless it already ran today; failures are logged and retried on the next tick. */
export async function assistantRetentionTick(
  now = new Date(),
  purge: (at: Date) => Promise<number> = purgeExpiredConversations,
): Promise<boolean> {
  const day = now.toISOString().slice(0, 10);
  if (state.lastRunDay === day) return false;
  state.lastRunDay = day;
  try {
    await purge(now);
  } catch (e) {
    state.lastRunDay = '';
    logger.error(
      { err: e instanceof Error ? e.message : String(e) },
      'assistant retention purge failed',
    );
  }
  return true;
}

/** Starts the hourly check; calling it twice is a no-op. */
export function startAssistantRetentionScheduler(): void {
  if (state.started) return;
  state.started = true;
  const tick = () => void assistantRetentionTick();
  const interval = setInterval(tick, CHECK_INTERVAL_MS);
  const boot = setTimeout(tick, BOOT_DELAY_MS);
  interval.unref?.();
  boot.unref?.();
  state.timers = [interval, boot as unknown as ReturnType<typeof setInterval>];
}

/** Stops the timers and clears the run state (tests and shutdown). */
export function stopAssistantRetentionScheduler(): void {
  for (const t of state.timers) clearInterval(t);
  state.timers = [];
  state.started = false;
  state.lastRunDay = '';
}
