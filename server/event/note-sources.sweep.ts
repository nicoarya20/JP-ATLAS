/** Retention of raw meeting photos: delete expired objects (keeping the transcript) and orphans of purged events. */
import { logger } from '../logger';
import {
  clearStorageKey,
  deleteSource,
  expiredRaw,
  orphans,
  postponeSweep,
} from './note-sources.repo';
import { dropPhoto } from './note-sources.storage';

/** Rows handled per step and run; a backlog drains over the next runs. */
export const SWEEP_BATCH = 100;
/** A row whose object could not be deleted waits this long, behind newer rows, before its next try. */
export const SWEEP_RETRY_DELAY_MS = 60 * 60 * 1000;

export type SweepResult = { rawDeleted: number; orphansRemoved: number; failed: number };

/**
 * One sweep at `now`. An object that cannot be deleted keeps its row, postponed by
 * `SWEEP_RETRY_DELAY_MS`, so a batch of failing rows never starves the newer ones.
 */
export async function sweepNoteSources(now: Date): Promise<SweepResult> {
  const result: SweepResult = { rawDeleted: 0, orphansRemoved: 0, failed: 0 };
  const retryAt = new Date(now.getTime() + SWEEP_RETRY_DELAY_MS);

  for (const row of await expiredRaw(now, SWEEP_BATCH)) {
    if (row.storageKey && !(await dropPhoto(row.storageKey, row.id))) {
      await postponeSweep(row.id, retryAt);
      result.failed += 1;
      continue;
    }
    await clearStorageKey(row.id);
    result.rawDeleted += 1;
  }

  for (const row of await orphans(SWEEP_BATCH)) {
    if (row.storageKey && !(await dropPhoto(row.storageKey, row.id))) {
      await postponeSweep(row.id, retryAt);
      result.failed += 1;
      continue;
    }
    await deleteSource(row.id);
    result.orphansRemoved += 1;
  }

  if (result.rawDeleted || result.orphansRemoved || result.failed) {
    logger.info(result, 'meeting photo sweep finished');
  }
  return result;
}
