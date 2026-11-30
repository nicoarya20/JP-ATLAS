/**
 * Hourly start of the meeting photo sweep (`note-sources.sweep.ts`), plus one run shortly after
 * boot, the cadence of `trash.scheduler.ts`. Safe to call twice; the sweep is idempotent.
 */
import { logger } from '../logger';
import { storageEnabled } from '../storage';
import { sweepNoteSources } from './note-sources.sweep';

const SWEEP_INTERVAL_MS = 60 * 60_000;
/** Gives Postgres and the migrations time to settle before the first run touches the DB. */
const BOOT_DELAY_MS = 25_000;

const g = globalThis as typeof globalThis & { __simplePmNoteSourceSweeper?: { started: boolean } };
// The SSR bundle is a second copy of this module, so the run state lives on globalThis (CLAUDE.md).
g.__simplePmNoteSourceSweeper ??= { started: false };
const state = g.__simplePmNoteSourceSweeper;

export function startNoteSourceSweeper(): void {
  if (state.started) return;
  state.started = true;
  const tick = () => {
    // Without storage there is no object to delete; rows stay for a later run with storage on.
    if (!storageEnabled()) return;
    sweepNoteSources(new Date()).catch((err) =>
      logger.error({ err }, 'meeting photo sweep crashed'),
    );
  };
  setInterval(tick, SWEEP_INTERVAL_MS).unref?.();
  setTimeout(tick, BOOT_DELAY_MS).unref?.();
}
