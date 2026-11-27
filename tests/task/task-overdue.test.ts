/**
 * The daily "Terlambat" card (H-C10): who gets one, once per task per day, and every path that closes
 * it — done, canceled, a moved due date, another worker, the Trash. Driven through the real services.
 */
import { afterAll, afterEach, describe, expect, it } from 'bun:test';
import { and, eq, isNull } from 'drizzle-orm';
import type { Principal } from '../../server/access/types';
import { db } from '../../server/db';
import { notification } from '../../server/db/schema';
import { listInbox } from '../../server/notification/notification.query';
import { type TaskAuthor, updateTask } from '../../server/task/task.service';
import {
  overdueCheck,
  resetOverdueSchedulerForTest,
} from '../../server/task/task-overdue.scheduler';
import { runOverdueTick } from '../../server/task/task-overdue.service';
import { trashTask } from '../../server/task/task-trash.service';
import { applyTransition } from '../../server/task/task-workflow.service';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'overdue' });
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

// 27 Nov 10.00 in Jakarta, the default team zone; the next morning is 28 Nov there.
const NOW = new Date('2026-11-27T03:00:00Z'); // test-only
const TOMORROW = new Date('2026-11-28T03:00:00Z'); // test-only
const clock = { now: NOW, today: '2026-11-27' };
const LATE = '2026-11-20'; // test-only
const principal = (u: TestUser): Principal => ({ id: u.id, appRole: u.role, impersonating: false });
const author = (u: TestUser): TaskAuthor => ({ principal: principal(u), name: u.name });

const overdueCards = (taskId: string) =>
  db
    .select()
    .from(notification)
    .where(and(eq(notification.kind, 'task_overdue'), eq(notification.refId, taskId)))
    .orderBy(notification.createdAt);
const openCards = async (taskId: string) =>
  (await overdueCards(taskId)).filter((c) => c.resolvedAt === null);

async function world() {
  const lead = await f.user({ role: 'project_manager' });
  const worker = await f.user();
  const mate = await f.user();
  const proj = await f.project({
    lead,
    members: [
      [worker, 'member'],
      [mate, 'member'],
    ],
  });
  const late = await f.task({ project: proj, creator: lead, assignee: worker, due: LATE });
  return { lead, worker, mate, proj, late };
}

describe('runOverdueTick', () => {
  it('writes one action card for whoever works on a late task, with the missed due date', async () => {
    const w = await world();
    const r = await runOverdueTick(NOW);
    expect(r.ok).toBe(true);
    expect(r.day).toBe('2026-11-27');
    const cards = await overdueCards(w.late.id);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      recipientId: w.worker.id,
      lane: 'action',
      actorId: null,
      dedupeKey: `task_overdue:task:${w.late.id}:2026-11-27`,
    });
    expect(cards[0]?.payload).toMatchObject({ number: w.late.number, dueDate: LATE });
    const inbox = await listInbox(principal(w.worker), { lane: 'action' }, NOW);
    if (!inbox.ok) throw new Error('inbox read failed');
    const item = inbox.items.find((i) => i.kind === 'task_overdue');
    expect(item?.sentence).toBe(`#${w.late.number} sudah lewat tenggat`);
  });

  it('leaves out tasks due today, done, canceled, unassigned, trashed or in a paused project', async () => {
    const w = await world();
    const paused = await f.project({
      lead: w.lead,
      members: [[w.worker, 'member']],
      status: 'on_hold',
    });
    const skipped = await Promise.all([
      f.task({ project: w.proj, assignee: w.worker, due: '2026-11-27' }),
      f.task({ project: w.proj, assignee: w.worker, due: LATE, status: 'done' }),
      f.task({ project: w.proj, assignee: w.worker, due: LATE, status: 'canceled' }),
      f.task({ project: w.proj, assignee: null, due: LATE }),
      f.task({ project: w.proj, assignee: w.worker, due: LATE, deletedAt: NOW }),
      f.task({ project: paused, assignee: w.worker, due: LATE }),
      f.task({ project: w.proj, assignee: w.worker, due: null }),
    ]);
    await runOverdueTick(NOW);
    for (const t of skipped) expect(await overdueCards(t.id)).toHaveLength(0);
    expect(await overdueCards(w.late.id)).toHaveLength(1);
  });

  it('runs twice on one day without a second card, and replaces it the next day', async () => {
    const w = await world();
    await runOverdueTick(NOW);
    const again = await runOverdueTick(NOW);
    expect(again.ok).toBe(true);
    expect(await overdueCards(w.late.id)).toHaveLength(1);
    await runOverdueTick(TOMORROW);
    const cards = await overdueCards(w.late.id);
    expect(cards).toHaveLength(2);
    expect(cards[0]).toMatchObject({ resolvedReason: 'superseded' });
    expect(cards[1]).toMatchObject({
      resolvedAt: null,
      dedupeKey: `task_overdue:task:${w.late.id}:2026-11-28`,
    });
  });

  it('pages through the late tasks without skipping one', async () => {
    const w = await world();
    const more = await Promise.all(
      [1, 2, 3].map(() => f.task({ project: w.proj, assignee: w.mate, due: LATE })),
    );
    await runOverdueTick(NOW, { pageSize: 1 });
    for (const t of [w.late, ...more]) expect(await openCards(t.id)).toHaveLength(1);
  });
});

describe('closing the overdue card', () => {
  it('closes when the task is completed', async () => {
    const w = await world();
    await runOverdueTick(NOW);
    const r = await applyTransition(author(w.worker), w.late.id, 'complete', {}, clock);
    expect(r.ok).toBe(true);
    expect(await openCards(w.late.id)).toHaveLength(0);
    expect((await overdueCards(w.late.id))[0]).toMatchObject({ resolvedReason: 'acted' });
  });

  it('closes when the task is canceled', async () => {
    const w = await world();
    await runOverdueTick(NOW);
    const r = await applyTransition(
      author(w.lead),
      w.late.id,
      'cancel',
      { category: 'not_needed' },
      clock,
    );
    expect(r.ok).toBe(true);
    expect(await openCards(w.late.id)).toHaveLength(0);
  });

  it('closes at once when the due date moves to today or later ("Geser tenggat")', async () => {
    const w = await world();
    await runOverdueTick(NOW);
    const r = await updateTask(author(w.worker), w.late.id, { dueDate: '2026-12-01' }, clock);
    expect(r.ok).toBe(true);
    expect(await openCards(w.late.id)).toHaveLength(0);
    expect((await overdueCards(w.late.id))[0]).toMatchObject({ resolvedReason: 'target_closed' });
  });

  it('stays open when the due date moves but is still in the past', async () => {
    const w = await world();
    await runOverdueTick(NOW);
    const r = await updateTask(author(w.lead), w.late.id, { dueDate: '2026-11-25' }, clock);
    expect(r.ok).toBe(true);
    expect(await openCards(w.late.id)).toHaveLength(1);
  });

  it('closes for the old worker when the task goes to someone else', async () => {
    const w = await world();
    await runOverdueTick(NOW);
    const r = await updateTask(author(w.lead), w.late.id, { assigneeId: w.mate.id }, clock);
    expect(r.ok).toBe(true);
    const open = await db
      .select()
      .from(notification)
      .where(
        and(
          eq(notification.kind, 'task_overdue'),
          eq(notification.refId, w.late.id),
          eq(notification.recipientId, w.worker.id),
          isNull(notification.resolvedAt),
        ),
      );
    expect(open).toHaveLength(0);
  });

  it('hides a trashed task at once and closes its card on the next run', async () => {
    const w = await world();
    await runOverdueTick(NOW);
    const r = await trashTask(principal(w.lead), w.late.id, NOW);
    expect(r.ok).toBe(true);
    const inbox = await listInbox(principal(w.worker), { lane: 'action' }, NOW);
    if (!inbox.ok) throw new Error('inbox read failed');
    expect(inbox.items.some((i) => i.ref.id === w.late.id)).toBe(false);
    const tick = await runOverdueTick(NOW);
    expect(tick.closed).toBeGreaterThanOrEqual(1);
    expect(await openCards(w.late.id)).toHaveLength(0);
  });
});

describe('overdueCheck (the scheduler step)', () => {
  it('runs once per team-zone day, whatever the hour of the check', async () => {
    resetOverdueSchedulerForTest();
    const w = await world();
    expect(await overdueCheck(NOW)).toBe(true);
    // 23.00 Jakarta on the same day: already done.
    expect(await overdueCheck(new Date('2026-11-27T16:00:00Z'))).toBe(false); // test-only
    // 00.30 Jakarta the next day, still 27 Nov in UTC: a new team-zone day.
    expect(await overdueCheck(new Date('2026-11-27T17:30:00Z'))).toBe(true); // test-only
    expect(await openCards(w.late.id)).toHaveLength(1);
    resetOverdueSchedulerForTest();
  });
});
