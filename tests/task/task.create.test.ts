/**
 * `insertTask` runs inside a caller's transaction (meeting outcomes create several tasks at once):
 * a rollback leaves no task, activity row or Inbox card, the optional `origin` lands on the
 * `created` activity, and `createTask` keeps writing exactly what it wrote before.
 */
import { afterAll, afterEach, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import type { Principal } from '../../server/access/types';
import { db } from '../../server/db';
import { notification, task, taskActivity } from '../../server/db/schema';
import { inTx } from '../../server/pm/tx';
import { insertTask } from '../../server/task/task.create';
import { createTask } from '../../server/task/task.service';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'taskcreate' });
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

const clock = { now: new Date('2026-10-10T03:00:00Z'), today: '2026-10-10' }; // test-only
const principal = (u: TestUser): Principal => ({ id: u.id, appRole: u.role, impersonating: false });
const ORIGIN = { eventId: 'evt-1', eventTitle: 'Rapat Mingguan', confirmedByName: 'Bu Rina' }; // test-only

async function world() {
  const lead = await f.user({ role: 'project_manager', name: 'Bu Rina' }); // test-only
  const worker = await f.user({ name: 'Pak Budi' }); // test-only
  const prj = await f.project({ lead, members: [[worker, 'member']] });
  return { lead, worker, prj, author: { principal: principal(lead), name: 'Bu Rina' } };
}

const rows = async (projectId: string) =>
  db.select({ id: task.id, number: task.number }).from(task).where(eq(task.projectId, projectId));

describe('insertTask inside an outer transaction', () => {
  it('leaves no task, activity or card when the outer transaction rolls back', async () => {
    const w = await world();
    const boom = new Error('outer failed'); // test-only
    const run = inTx(async (tx) => {
      const r = await insertTask(
        tx,
        w.author,
        { projectId: w.prj.id, title: 'Tindak lanjut', assigneeId: w.worker.id, origin: ORIGIN },
        clock,
      );
      expect(r.ok).toBe(true);
      throw boom;
    });
    await expect(run).rejects.toBe(boom);
    expect(await rows(w.prj.id)).toEqual([]);
    const acts = await db.select().from(taskActivity).where(eq(taskActivity.actorId, w.lead.id));
    expect(acts).toEqual([]);
    const cards = await db
      .select()
      .from(notification)
      .where(eq(notification.recipientId, w.worker.id));
    expect(cards).toEqual([]);
  });

  it('commits two tasks together when the outer transaction succeeds', async () => {
    const w = await world();
    await inTx(async (tx) => {
      await insertTask(tx, w.author, { projectId: w.prj.id, title: 'Satu' }, clock);
      await insertTask(tx, w.author, { projectId: w.prj.id, title: 'Dua' }, clock);
    });
    expect((await rows(w.prj.id)).length).toBe(2);
  });

  it('writes the assignee card when the outer transaction commits (control for the rollback test)', async () => {
    const w = await world();
    await inTx((tx) =>
      insertTask(
        tx,
        w.author,
        { projectId: w.prj.id, title: 'Satu', assigneeId: w.worker.id },
        clock,
      ),
    );
    const cards = await db
      .select()
      .from(notification)
      .where(eq(notification.recipientId, w.worker.id));
    expect(cards.length).toBeGreaterThan(0);
  });

  it('returns a refusal without writing when the input is invalid', async () => {
    const w = await world();
    const r = await inTx((tx) =>
      insertTask(tx, w.author, { projectId: w.prj.id, title: ' ' }, clock),
    );
    expect(r.ok).toBe(false);
    expect(await rows(w.prj.id)).toEqual([]);
  });
});

describe('createTask', () => {
  it('stores the origin on the created activity when given', async () => {
    const w = await world();
    const r = await createTask(
      w.author,
      { projectId: w.prj.id, title: 'Dari rapat', origin: ORIGIN },
      clock,
    );
    expect(r.ok).toBe(true);
    const [t] = await rows(w.prj.id);
    const [act] = await db
      .select()
      .from(taskActivity)
      .where(eq(taskActivity.taskId, t?.id ?? ''));
    expect(act?.action).toBe('created');
    expect(act?.payload).toEqual({ number: t?.number, origin: ORIGIN });
  });

  it('keeps the plain payload without an origin', async () => {
    const w = await world();
    const r = await createTask(w.author, { projectId: w.prj.id, title: 'Biasa' }, clock);
    expect(r.ok).toBe(true);
    const [t] = await rows(w.prj.id);
    const [act] = await db
      .select()
      .from(taskActivity)
      .where(eq(taskActivity.taskId, t?.id ?? ''));
    expect(act?.payload).toEqual({ number: t?.number });
  });
});
