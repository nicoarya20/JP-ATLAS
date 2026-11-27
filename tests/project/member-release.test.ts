/**
 * TD-01/PRJ-09: removing a member or moving them to viewer releases their open tasks in the same
 * transaction, writes the reason into each task's history, and leaves closed work alone.
 */
import { afterAll, afterEach, describe, expect, it } from 'bun:test';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../../server/db';
import { notification, task, taskActivity } from '../../server/db/schema';
import { changeMemberRole, removeMember } from '../../server/project/member.service';
import { countMemberOpenTasks } from '../../server/project/member-open-tasks.query';
import { toPrincipal } from '../../server/project/membership.query';
import { createTask } from '../../server/task/task.service';
import { RELEASE_REASONS } from '../../server/task/task-release.write';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'mbrrel' });
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

const CLOCK = { now: new Date(), today: new Date().toISOString().slice(0, 10) };
const principal = (u: TestUser) => ({
  ...toPrincipal({ user: u, role: u.role }),
  impersonating: false,
});

/** Lead + a worker with one task per status (one open task trashed), a mate, and a second project. */
async function scene() {
  const lead = await f.user({ role: 'project_manager' });
  const worker = await f.user();
  const mate = await f.user();
  const prj = await f.project({
    lead,
    members: [
      [worker, 'member'],
      [mate, 'member'],
    ],
  });
  const other = await f.project({ lead, members: [[worker, 'member']] });
  const open = [
    await f.task({ project: prj, assignee: worker, status: 'todo' }),
    await f.task({ project: prj, assignee: worker, status: 'in_progress' }),
    await f.task({ project: prj, assignee: worker, status: 'in_review', reviewer: lead }),
    await f.task({ project: prj, assignee: worker, status: 'todo', deletedAt: new Date() }),
  ];
  const closed = [
    await f.task({ project: prj, assignee: worker, status: 'done' }),
    await f.task({ project: prj, assignee: worker, status: 'canceled' }),
  ];
  const mateTask = await f.task({ project: prj, assignee: mate, status: 'todo' });
  const elsewhere = await f.task({ project: other, assignee: worker, status: 'todo' });
  return { lead, worker, mate, prj, open, closed, mateTask, elsewhere };
}

const assigneesOf = async (ids: string[]) =>
  Object.fromEntries(
    (
      await db
        .select({ id: task.id, assigneeId: task.assigneeId })
        .from(task)
        .where(inArray(task.id, ids))
    ).map((r) => [r.id, r.assigneeId]),
  );

const releaseRows = (ids: string[]) =>
  db
    .select()
    .from(taskActivity)
    .where(and(inArray(taskActivity.taskId, ids), eq(taskActivity.action, 'assignee_changed')));

describe('removeMember releases open tasks', () => {
  it('clears the assignee of open tasks only and records why', async () => {
    const s = await scene();
    const openIds = s.open.map((t) => t.id);
    expect(await countMemberOpenTasks(principal(s.lead), s.prj.id, s.worker.id)).toBe(4);

    const r = await removeMember(principal(s.lead), s.prj.id, s.worker.id);
    expect(r.ok).toBe(true);

    const after = await assigneesOf([
      ...openIds,
      ...s.closed.map((t) => t.id),
      s.mateTask.id,
      s.elsewhere.id,
    ]);
    for (const id of openIds) expect(after[id]).toBeNull();
    for (const t of s.closed) expect(after[t.id]).toBe(s.worker.id);
    expect(after[s.mateTask.id]).toBe(s.mate.id);
    expect(after[s.elsewhere.id]).toBe(s.worker.id);

    const rows = await releaseRows(openIds);
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row.actorId).toBe(s.lead.id);
      expect(row.actorName).toBe(s.lead.name);
      expect(row.payload).toEqual({
        from: s.worker.id,
        to: null,
        reason: RELEASE_REASONS.removed,
      });
    }
    expect(await releaseRows(s.closed.map((t) => t.id))).toHaveLength(0);
  });

  it('sends the removed person no card: they no longer read the project', async () => {
    const s = await scene();
    await removeMember(principal(s.lead), s.prj.id, s.worker.id);
    const cards = await db
      .select()
      .from(notification)
      .where(and(eq(notification.recipientId, s.worker.id), eq(notification.projectId, s.prj.id)));
    expect(cards).toHaveLength(0);
  });

  it('releases nothing when the removal is refused', async () => {
    const s = await scene();
    const r = await removeMember(principal(s.worker), s.prj.id, s.mate.id);
    expect(r.ok).toBe(false);
    expect((await assigneesOf([s.mateTask.id]))[s.mateTask.id]).toBe(s.mate.id);
  });
});

describe('changeMemberRole releases open tasks on the way to viewer', () => {
  it('releases with the demotion reason and hands the Inbox card over', async () => {
    const s = await scene();
    const created = await createTask(
      { principal: principal(s.lead), name: s.lead.name },
      { projectId: s.prj.id, title: 'Cat ulang pagar', assigneeId: s.worker.id }, // test-only
      CLOCK,
    );
    if (!created.ok) throw new Error(`createTask refused: ${created.code}`);
    // Activity rows cascade with the task; the task itself was written by the service, not the factory.
    cleaner.track('task', created.task.id);
    const createdId = created.task.id;

    const r = await changeMemberRole(principal(s.lead), s.prj.id, s.worker.id, 'viewer');
    expect(r).toEqual({ ok: true, value: { userId: s.worker.id, role: 'viewer' } });

    const ids = [...s.open.map((t) => t.id), createdId];
    const after = await assigneesOf(ids);
    for (const id of ids) expect(after[id]).toBeNull();
    const rows = await releaseRows(ids);
    const reasons = rows.map((x) => (x.payload as { reason?: string }).reason);
    expect(reasons.filter((x) => x === RELEASE_REASONS.demoted)).toHaveLength(5);

    const cards = await db
      .select()
      .from(notification)
      .where(and(eq(notification.recipientId, s.worker.id), eq(notification.refId, createdId)))
      .orderBy(notification.createdAt, notification.kind);
    expect(cards.map((c) => [c.kind, c.resolvedReason])).toEqual([
      ['task_assigned', 'superseded'],
      ['task_unassigned', null],
    ]);
  });

  it('keeps the tasks of someone who still works on them', async () => {
    const s = await scene();
    await changeMemberRole(principal(s.lead), s.prj.id, s.worker.id, 'manager');
    const after = await assigneesOf(s.open.map((t) => t.id));
    for (const t of s.open) expect(after[t.id]).toBe(s.worker.id);
    expect(await releaseRows(s.open.map((t) => t.id))).toHaveLength(0);
  });
});

describe('countMemberOpenTasks', () => {
  it('answers null for a non-member target or a caller who cannot see the project', async () => {
    const s = await scene();
    const outsider = await f.user();
    expect(await countMemberOpenTasks(principal(s.lead), s.prj.id, outsider.id)).toBeNull();
    expect(await countMemberOpenTasks(principal(outsider), s.prj.id, s.worker.id)).toBeNull();
    expect(await countMemberOpenTasks(principal(s.mate), s.prj.id, s.mate.id)).toBe(1);
  });
});
