/**
 * The write behind `createTask`, runnable inside a transaction the caller already holds, so several
 * tasks (e.g. the outcomes of one meeting) can land together or not at all. Inside the caller's `tx`
 * the Inbox cards are written too (`emitTaskAssigned` uses that same `tx`), so a rollback takes the
 * task, its activity row and its cards down together; nothing here touches the network or storage.
 */
import { eq } from 'drizzle-orm';
import { levelOf } from '../access/level';
import { canCreateTask, resolveNeedsReviewOnCreate } from '../access/task.policy';
import { project, task, taskActivity, taskChecklistItem } from '../db/schema';
import { logger } from '../logger';
import { emitTaskAssigned } from '../notification/emit.task';
import type { Tx } from '../pm/tx';
import { loadMembership } from '../project/membership.query';
import { announcePhaseStatus, watchPhaseStatus } from '../project/project-plan.status';
import type { TaskClock } from './task.dto';
import { TASK_ACTIVITY, TASK_WRITE_MESSAGES } from './task.limits';
import type { CreateTaskInput, TaskAuthor } from './task.service';
import { checkPhase } from './task-phase.write';
import {
  checkWorker,
  invalid,
  type Refusal,
  refused,
  resolveKind,
  startAfterDue,
} from './task-write.check';

/** A write's outcome before the detail is read back: a refusal, or the new task's id. */
export type Written = Refusal | { ok: true; id: string };

/** Validates and inserts a task, its checklist, `created` activity and cards inside the caller's `tx`. */
export async function insertTask(
  tx: Tx,
  author: TaskAuthor,
  input: CreateTaskInput,
  clock: TaskClock,
): Promise<Written> {
  const p = author.principal;
  const title = input.title.trim();
  const steps = (input.checklist ?? []).map((s) => s.trim());
  if (!title) return invalid(TASK_WRITE_MESSAGES.emptyTitle);
  if (steps.some((s) => !s)) return invalid(TASK_WRITE_MESSAGES.emptyStep);
  if (startAfterDue(input.startDate, input.dueDate)) {
    return invalid(TASK_WRITE_MESSAGES.startAfterDue);
  }

  // Every refusal below returns before the first insert, so nothing is left half written.
  const [proj] = await tx
    .select({
      id: project.id,
      status: project.status,
      leadId: project.leadId,
      deletedAt: project.deletedAt,
      deletedBy: project.deletedBy,
      needsReviewDefault: project.tasksNeedReviewDefault,
    })
    .from(project)
    .where(eq(project.id, input.projectId));
  if (!proj) return refused('NOT_FOUND');
  const m = (await loadMembership(p.id, [proj.id], tx)).get(proj.id) ?? null;
  const allowed = canCreateTask(p, proj, m);
  if (!allowed.ok) return refused(allowed.code);
  const badWorker = input.assigneeId ? await checkWorker(tx, proj.id, input.assigneeId) : null;
  if (badWorker) return badWorker;
  const kindId = await resolveKind(tx, proj.id, input.kindId);
  if (typeof kindId !== 'string') return kindId;
  const badPhase = input.phaseId ? await checkPhase(tx, proj.id, input.phaseId) : null;
  if (badPhase) return badPhase;
  // Always false while the review UI is off (M25); the route already refuses `needsReview: true`.
  const needsReview = resolveNeedsReviewOnCreate({
    projectDefault: proj.needsReviewDefault,
    level: levelOf(p, m),
  }).value;

  // H-B10: a new task may move its phase's automatic status (e.g. a finished phase reopens).
  const phaseWatch = await watchPhaseStatus(tx, { phaseIds: [input.phaseId] });
  const [row] = await tx
    .insert(task)
    .values({
      projectId: proj.id,
      kindId,
      phaseId: input.phaseId ?? null,
      title,
      description: input.description?.trim() || null,
      priority: input.priority ?? 'medium',
      assigneeId: input.assigneeId ?? null,
      needsReview,
      createdBy: p.id,
      startDate: input.startDate ?? null,
      dueDate: input.dueDate ?? null,
      lastActivityAt: clock.now,
    })
    .returning({ id: task.id, number: task.number });
  if (!row) throw new Error(`Task insert into project ${proj.id} returned no row`);
  if (steps.length > 0) {
    await tx
      .insert(taskChecklistItem)
      .values(steps.map((text, position) => ({ taskId: row.id, text, position })));
  }
  const acts = await tx
    .insert(taskActivity)
    .values({
      taskId: row.id,
      actorId: p.id,
      actorName: author.name,
      action: TASK_ACTIVITY.created,
      payload: input.origin ? { number: row.number, origin: input.origin } : { number: row.number },
    })
    .returning({ id: taskActivity.id, action: taskActivity.action });
  await emitTaskAssigned(tx, row.id, { by: p.id, acts, at: clock.now });
  await announcePhaseStatus(tx, p, phaseWatch);
  logger.info({ taskId: row.id, projectId: proj.id, actorId: p.id }, 'task created');
  return { ok: true, id: row.id };
}
