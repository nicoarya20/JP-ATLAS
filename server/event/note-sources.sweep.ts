/**
 * Retention of raw meeting photos and recordings: delete expired objects (keeping the transcript),
 * chunk objects of live recordings, and orphans of purged events.
 */
import { logger } from '../logger';
import { clearChunkKey, sweepableChunks } from './note-live.repo';
import { dropChunkObjects } from './note-live.service';
import { clearStorageKey, deleteSource } from './note-sources.repo';
import { dropRaw } from './note-sources.storage';
import { expiredRaw, orphans, postponeSweep } from './note-sources.sweep.repo';

/** Rows handled per step and run; a backlog drains over the next runs. */
export const SWEEP_BATCH = 100;
/** A row whose object could not be deleted waits this long, behind newer rows, before its next try. */
export const SWEEP_RETRY_DELAY_MS = 60 * 60 * 1000;

export type SweepResult = {
  rawDeleted: number;
  /** Objects of live recording chunks (unsent text pieces, unjoined parts) deleted. */
  chunksDeleted: number;
  orphansRemoved: number;
  failed: number;
};

/**
 * One sweep at `now`. An object that cannot be deleted keeps its row, postponed by
 * `SWEEP_RETRY_DELAY_MS`, so a batch of failing rows never starves the newer ones.
 */
export async function sweepNoteSources(now: Date): Promise<SweepResult> {
  const result: SweepResult = { rawDeleted: 0, chunksDeleted: 0, orphansRemoved: 0, failed: 0 };
  const retryAt = new Date(now.getTime() + SWEEP_RETRY_DELAY_MS);

  for (const row of await expiredRaw(now, SWEEP_BATCH)) {
    if (row.storageKey && !(await dropRaw(row.storageKey, row.id))) {
      await postponeSweep(row.id, retryAt);
      result.failed += 1;
      continue;
    }
    await clearStorageKey(row.id);
    result.rawDeleted += 1;
  }

  // Chunks of expired or orphaned live recordings (an abandoned session never joined its parts).
  for (const c of await sweepableChunks(now, SWEEP_BATCH)) {
    if (!(await dropRaw(c.storageKey, c.sourceId))) {
      await postponeSweep(c.sourceId, retryAt);
      result.failed += 1;
      continue;
    }
    await clearChunkKey(c.id);
    result.chunksDeleted += 1;
  }

  for (const row of await orphans(SWEEP_BATCH)) {
    // Deleting the row cascades to its chunks, so their objects go first.
    const chunksGone = await dropChunkObjects(row.id);
    if (!chunksGone || (row.storageKey && !(await dropRaw(row.storageKey, row.id)))) {
      await postponeSweep(row.id, retryAt);
      result.failed += 1;
      continue;
    }
    await deleteSource(row.id);
    result.orphansRemoved += 1;
  }

  if (result.rawDeleted || result.chunksDeleted || result.orphansRemoved || result.failed) {
    logger.info(result, 'meeting photo sweep finished');
  }
  return result;
}
