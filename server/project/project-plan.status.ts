/**
 * Database side of the automatic phase status (H-B10; the rule is in `project-plan.derive.ts`).
 * `loadPhaseTaskStats` feeds every read of a phase. `watchPhaseStatus` + `announcePhaseStatus` wrap a
 * task write: they read the derived status of the touched phases before and after it, inside the
 * same transaction, and record each change in the project activity — so "memulai fase X" appears
 * whether a manager set it by hand or a task moved it. Phases set by hand are skipped: their status
 * does not follow the tasks. A constant number of statements per write, whatever the phase count.
 */
import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import type { Principal } from '../access/types';
import { projectPhase, task } from '../db/schema';
import type { PhaseStatus } from '../pm/enums';
import { isLive } from '../pm/soft-delete';
import type { Executor, Tx } from '../pm/tx';
import { logActivity } from './project.service';
import {
  derivePhaseStatus,
  NO_PHASE_TASKS,
  type PhaseTaskStats,
  STARTED_TASK_STATUSES,
  statusActivityAction,
} from './project-plan.derive';

const STARTED = sql.join(
  STARTED_TASK_STATUSES.map((s) => sql`${s}`),
  sql`, `,
);

const COUNTED = and(isLive(task), ne(task.status, 'canceled'));
const TASK_COUNT = sql<number>`count(*)::int`;
const DONE_COUNT = sql<number>`(count(*) filter (where ${task.status} = 'done'))::int`;
const STARTED_COUNT = sql<number>`(count(*) filter (where ${task.status} in (${STARTED})))::int`;

/**
 * The three status counts per phase of the tasks of `projectIds`, as a subquery to LEFT JOIN on
 * `phaseId` — so a list reads phases and their automatic status in one statement.
 */
export function phaseCountsByProject(exec: Executor, projectIds: readonly string[]) {
  return exec
    .select({
      phaseId: task.phaseId,
      taskCount: TASK_COUNT.as('task_count'),
      doneCount: DONE_COUNT.as('done_count'),
      startedCount: STARTED_COUNT.as('started_count'),
    })
    .from(task)
    .where(and(inArray(task.projectId, [...projectIds]), COUNTED))
    .groupBy(task.phaseId)
    .as('phase_counts');
}

/** Task numbers per phase id, in one grouped query; a phase with no counted task is absent. */
export async function loadPhaseTaskStats(
  exec: Executor,
  phaseIds: readonly string[],
): Promise<Map<string, PhaseTaskStats>> {
  if (phaseIds.length === 0) return new Map();
  const rows = await exec
    .select({
      phaseId: task.phaseId,
      taskCount: TASK_COUNT,
      doneCount: DONE_COUNT,
      startedCount: STARTED_COUNT,
      firstStartedAt:
        sql<Date | null>`min(coalesce(${task.startedAt}, ${task.completedAt})) filter (where ${task.status} in (${STARTED}))`.mapWith(
          task.startedAt,
        ),
      lastDoneAt:
        sql<Date | null>`max(${task.completedAt}) filter (where ${task.status} = 'done')`.mapWith(
          task.completedAt,
        ),
    })
    .from(task)
    .where(and(inArray(task.phaseId, [...phaseIds]), COUNTED))
    .groupBy(task.phaseId);
  const out = new Map<string, PhaseTaskStats>();
  for (const { phaseId, ...stats } of rows) if (phaseId) out.set(phaseId, stats);
  return out;
}

type Watched = { id: string; projectId: string; name: string; status: PhaseStatus };
/** What `announcePhaseStatus` compares against: the automatic phases a write may move. */
export type PhaseWatch = readonly Watched[];

/** The derived status of each automatic phase among `ids`. */
async function snapshot(tx: Tx, ids: readonly string[]): Promise<Watched[]> {
  if (ids.length === 0) return [];
  const rows = await tx
    .select({ id: projectPhase.id, projectId: projectPhase.projectId, name: projectPhase.name })
    .from(projectPhase)
    .where(and(inArray(projectPhase.id, [...ids]), eq(projectPhase.statusManual, false)));
  const stats = await loadPhaseTaskStats(
    tx,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({ ...r, status: derivePhaseStatus(stats.get(r.id) ?? NO_PHASE_TASKS) }));
}

/**
 * Call before a task write: the phase of `taskId` (as it is now) and any `phaseIds` the write moves
 * the task into. Nulls and repeats are ignored.
 */
export async function watchPhaseStatus(
  tx: Tx,
  ref: { taskId?: string; phaseIds?: readonly (string | null | undefined)[] },
): Promise<PhaseWatch> {
  const ids = new Set<string>();
  for (const id of ref.phaseIds ?? []) if (id) ids.add(id);
  if (ref.taskId) {
    const [row] = await tx
      .select({ phaseId: task.phaseId })
      .from(task)
      .where(eq(task.id, ref.taskId));
    if (row?.phaseId) ids.add(row.phaseId);
  }
  return snapshot(tx, [...ids]);
}

/** Call after the write, on the same `tx`: logs one activity per watched phase whose status moved. */
export async function announcePhaseStatus(tx: Tx, p: Principal, before: PhaseWatch): Promise<void> {
  if (before.length === 0) return;
  const after = new Map(
    (
      await snapshot(
        tx,
        before.map((b) => b.id),
      )
    ).map((a) => [a.id, a]),
  );
  for (const was of before) {
    const now = after.get(was.id);
    if (!now || now.status === was.status) continue;
    await logActivity(tx, p, was.projectId, statusActivityAction(was.status, now.status), {
      phaseId: was.id,
      name: was.name,
      status: { from: was.status, to: now.status },
      source: 'auto',
    });
  }
}
