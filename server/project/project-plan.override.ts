/**
 * A manager setting a phase status by hand (H-B10): the override, or the way back to the automatic
 * status. Only the patch and the activity it implies are decided here; `updatePhase` writes them.
 */
import type { projectPhase } from '../db/schema';
import type { PhaseStatus } from '../pm/enums';
import type { Tx } from '../pm/tx';
import {
  derivePhaseStatus,
  effectivePhaseStatus,
  NO_PHASE_TASKS,
  statusActivityAction,
} from './project-plan.derive';
import { loadPhaseTaskStats } from './project-plan.status';

type PhaseRow = typeof projectPhase.$inferSelect;

/** What a status edit changes: the columns, and the status move to record (null = the shown status stays). */
export type StatusMove = {
  patch: Partial<typeof projectPhase.$inferInsert>;
  activity: {
    action: string;
    from: PhaseStatus;
    to: PhaseStatus;
    source: 'manual' | 'auto';
  } | null;
};

/**
 * The move `wanted` implies for `cur`, or null when nothing changes. A status equal to the one an
 * automatic phase already shows changes nothing (it stays automatic); any other status pins it by
 * hand. `null` hands a pinned phase back to its tasks. `startedAt` is kept from the shown status the
 * first time the phase leaves "not started"; `finishedAt` is set on "done" and cleared otherwise.
 */
export async function statusPatch(
  tx: Tx,
  cur: PhaseRow,
  wanted: PhaseStatus | null,
  now: Date,
): Promise<StatusMove | null> {
  const stats = (await loadPhaseTaskStats(tx, [cur.id])).get(cur.id) ?? NO_PHASE_TASKS;
  const shown = effectivePhaseStatus(cur, stats);
  if (wanted === null) {
    if (!cur.statusManual) return null;
    const derived = derivePhaseStatus(stats);
    const moved = derived !== cur.status;
    return {
      patch: { statusManual: false },
      activity: moved
        ? {
            action: statusActivityAction(cur.status, derived),
            from: cur.status,
            to: derived,
            source: 'auto',
          }
        : null,
    };
  }
  // Pinned and asked for the same, or automatic and asked for what the tasks already say.
  if (wanted === shown.status) return null;
  const keptFinish = shown.status === 'done' ? shown.finishedAt : null;
  return {
    patch: {
      statusManual: true,
      status: wanted,
      startedAt: wanted === 'not_started' ? null : (shown.startedAt ?? now),
      finishedAt: wanted === 'done' ? (keptFinish ?? now) : null,
    },
    activity: {
      action: statusActivityAction(shown.status, wanted),
      from: shown.status,
      to: wanted,
      source: 'manual',
    },
  };
}
