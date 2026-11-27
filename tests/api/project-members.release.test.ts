/** TD-01/PRJ-09 through the real router: the open-task count the T2 dialog shows, and the release on removal. */
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { inArray } from 'drizzle-orm';
import { db } from '../../server/db';
import { task } from '../../server/db/schema';
import { rateLimiter } from '../../server/rate-limit';
import { call, expectApiError } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'mbrrelapi' });
beforeEach(() => {
  auth.as(null);
  rateLimiter.reset();
});
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

const openTasks = (projectId: string, userId: string) =>
  `/app/projects/${projectId}/members/${userId}/open-tasks`;

async function scene() {
  const lead = await f.user({ role: 'project_manager' });
  const worker = await f.user();
  const prj = await f.project({ lead, members: [[worker, 'member']] });
  const open = [
    await f.task({ project: prj, assignee: worker, status: 'todo' }),
    await f.task({ project: prj, assignee: worker, status: 'in_progress' }),
  ];
  const done = await f.task({ project: prj, assignee: worker, status: 'done' });
  return { lead, worker, prj, open, done };
}

describe('GET /projects/:id/members/:userId/open-tasks', () => {
  it('is 401 without a session', async () => {
    expectApiError(await call('GET', openTasks('p1', 'u1')), 401, 'UNAUTHORIZED');
  });

  it('counts the open tasks only', async () => {
    const s = await scene();
    auth.as(s.lead);
    const res = await call('GET', openTasks(s.prj.id, s.worker.id));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ count: 2 });
  });

  it('is 404 for an outsider and for someone who is not a member', async () => {
    const s = await scene();
    const outsider = await f.user();
    auth.as(outsider);
    expectApiError(await call('GET', openTasks(s.prj.id, s.worker.id)), 404, 'NOT_FOUND');
    auth.as(s.lead);
    expectApiError(await call('GET', openTasks(s.prj.id, outsider.id)), 404, 'NOT_FOUND');
  });
});

describe('DELETE /projects/:id/members/:userId', () => {
  it('releases the removed member open tasks and leaves the done one', async () => {
    const s = await scene();
    auth.as(s.lead);
    const res = await call('DELETE', `/app/projects/${s.prj.id}/members/${s.worker.id}`);
    expect(res.status).toBe(200);
    const rows = await db
      .select({ id: task.id, assigneeId: task.assigneeId })
      .from(task)
      .where(inArray(task.id, [...s.open.map((t) => t.id), s.done.id]));
    const byId = Object.fromEntries(rows.map((r) => [r.id, r.assigneeId]));
    for (const t of s.open) expect(byId[t.id]).toBeNull();
    expect(byId[s.done.id]).toBe(s.worker.id);
    expect((await call('GET', openTasks(s.prj.id, s.worker.id))).status).toBe(404);
  });
});
