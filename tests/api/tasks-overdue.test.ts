/**
 * `POST /api/app/tasks/:ref/overdue/help` (H-C10 "Minta bantuan"): a comment in the caller's name and
 * one card per project manager per day, closed when that manager writes on the task or the task is done.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { and, eq } from 'drizzle-orm';
import { db } from '../../server/db';
import { notification, taskComment } from '../../server/db/schema';
import { addComment } from '../../server/task/task-comment.service';
import { OVERDUE_HELP_COPY } from '../../server/task/task-overdue-help.service';
import { applyTransition } from '../../server/task/task-workflow.service';
import { call, expectApiError, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'odhelp' });
beforeEach(() => {
  auth.as(null);
  resetApiLimiters();
});
afterEach(() => cleaner.flushTest());
afterAll(async () => {
  resetApiLimiters();
  await cleaner.flushAll();
});

const LATE = '2026-11-20'; // test-only
const clock = { now: new Date(), today: '2026-11-27' }; // test-only
const author = (u: TestUser) => ({
  principal: { id: u.id, appRole: u.role, impersonating: false },
  name: u.name,
});

async function world() {
  const lead = await f.user({ role: 'project_manager' });
  const coLead = await f.user();
  const worker = await f.user();
  const outsider = await f.user();
  const proj = await f.project({
    lead,
    members: [
      [coLead, 'manager'],
      [worker, 'member'],
    ],
  });
  const t = await f.task({ project: proj, creator: lead, assignee: worker, due: LATE });
  return { lead, coLead, worker, outsider, proj, t, path: `/app/tasks/${t.number}/overdue/help` };
}

const helpCards = (taskId: string) =>
  db
    .select()
    .from(notification)
    .where(and(eq(notification.kind, 'task_help_requested'), eq(notification.refId, taskId)))
    .orderBy(notification.recipientId);

describe('POST /tasks/:ref/overdue/help', () => {
  it('answers 401 without a session', async () => {
    const w = await world();
    expectApiError(await call('POST', w.path), 401, 'UNAUTHORIZED');
  });

  it('comments for help and gives every manager one card', async () => {
    const w = await world();
    auth.as(w.worker);
    const res = await call('POST', w.path);
    expect(res.status).toBe(201);
    expect(res.body.notified).toBe(2);
    expect(res.body.comment.body).toBe(OVERDUE_HELP_COPY.withDue('20 November 2026'));
    const comments = await db.select().from(taskComment).where(eq(taskComment.taskId, w.t.id));
    expect(comments.map((c) => c.authorId)).toEqual([w.worker.id]);
    const cards = await helpCards(w.t.id);
    expect(cards.map((c) => c.recipientId).sort()).toEqual([w.lead.id, w.coLead.id].sort());
    expect(cards.every((c) => c.lane === 'action' && c.actorId === w.worker.id)).toBe(true);
  });

  it('does not ring a second time on the same day', async () => {
    const w = await world();
    auth.as(w.worker);
    await call('POST', w.path);
    const again = await call('POST', w.path);
    expect(again.status).toBe(201);
    expect(await helpCards(w.t.id)).toHaveLength(2);
  });

  it("closes a manager's card once they comment, and every card when the task is done", async () => {
    const w = await world();
    auth.as(w.worker);
    await call('POST', w.path);
    const reply = await addComment(author(w.lead), w.t.id, 'Saya bantu cek besok.', clock); // test-only
    expect(reply.ok).toBe(true);
    const afterReply = await helpCards(w.t.id);
    expect(afterReply.find((c) => c.recipientId === w.lead.id)?.resolvedReason).toBe('acted');
    expect(afterReply.find((c) => c.recipientId === w.coLead.id)?.resolvedAt).toBeNull();
    const done = await applyTransition(author(w.worker), w.t.id, 'complete', {}, clock);
    expect(done.ok).toBe(true);
    expect((await helpCards(w.t.id)).every((c) => c.resolvedAt !== null)).toBe(true);
  });

  it('refuses a done task with 409 and a task the caller cannot see with 404', async () => {
    const w = await world();
    const finished = await f.task({
      project: w.proj,
      assignee: w.worker,
      due: LATE,
      status: 'done',
    });
    auth.as(w.worker);
    expectApiError(
      await call('POST', `/app/tasks/${finished.number}/overdue/help`),
      409,
      'WRONG_STATE',
    );
    auth.as(w.outsider);
    expectApiError(await call('POST', w.path), 404, 'NOT_FOUND');
    expect(await helpCards(w.t.id)).toHaveLength(0);
  });
});
