/**
 * The automatic status of a phase (H-B10), derived from its tasks at read time — like a project's
 * condition, it is computed in code and never stored. Pure and browser-safe. The pool is the one
 * phase progress already counts: live tasks that are not canceled.
 *
 * - "Belum mulai" (`not_started`): no task in the phase is being worked on or done (an empty phase too).
 * - "Berjalan" (`in_progress`): at least one task is in progress, in review or done.
 * - "Selesai" (`done`): the phase has tasks and every one of them is done.
 *
 * A manager may override it (`project_phase.status_manual`); then the stored status is shown instead.
 */
import type { PhaseStatus } from '../pm/enums';

/** Per-phase task numbers one grouped query yields (`loadPhaseTaskStats`). */
export type PhaseTaskStats = {
  taskCount: number;
  doneCount: number;
  /** Tasks in progress, in review or done. */
  startedCount: number;
  /** Earliest time a counted task started (or was done, when it skipped "in progress"). */
  firstStartedAt: Date | null;
  /** Latest time a counted task was done. */
  lastDoneAt: Date | null;
};

export const NO_PHASE_TASKS: PhaseTaskStats = {
  taskCount: 0,
  doneCount: 0,
  startedCount: 0,
  firstStartedAt: null,
  lastDoneAt: null,
};

/** Task statuses that mean "work on this phase has begun". */
export const STARTED_TASK_STATUSES = ['in_progress', 'in_review', 'done'] as const;

export function derivePhaseStatus(
  s: Pick<PhaseTaskStats, 'taskCount' | 'doneCount' | 'startedCount'>,
): PhaseStatus {
  if (s.taskCount > 0 && s.doneCount === s.taskCount) return 'done';
  return s.startedCount > 0 ? 'in_progress' : 'not_started';
}

/** Where the shown status comes from: the tasks, or a manager's hand. */
export type PhaseStatusSource = 'auto' | 'manual';

type StoredStatus = {
  status: PhaseStatus;
  statusManual: boolean;
  startedAt: Date | null;
  finishedAt: Date | null;
};

/** The status a phase shows, with the stamps that go with it. */
export function effectivePhaseStatus(row: StoredStatus, stats: PhaseTaskStats) {
  if (row.statusManual) {
    return {
      status: row.status,
      statusSource: 'manual' as PhaseStatusSource,
      startedAt: row.startedAt,
      finishedAt: row.finishedAt,
    };
  }
  const status = derivePhaseStatus(stats);
  return {
    status,
    statusSource: 'auto' as PhaseStatusSource,
    startedAt: status === 'not_started' ? null : stats.firstStartedAt,
    finishedAt: status === 'done' ? stats.lastDoneAt : null,
  };
}

/**
 * The project activity a status move is recorded as: the two words the feed already has a sentence
 * for ("memulai fase X", "menyelesaikan fase X"), else a plain phase edit.
 */
export function statusActivityAction(from: PhaseStatus, to: PhaseStatus): string {
  if (to === 'done') return 'phase.finished';
  if (from === 'not_started' && to === 'in_progress') return 'phase.started';
  return 'phase.updated';
}
