/** `GET /api/app/projects/stats`: session only, not swallowed by `/:id`, counts in the caller's scope. */
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { call, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'prjstatapi' });

beforeEach(() => {
  auth.as(null);
  resetApiLimiters();
});
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

describe('GET /api/app/projects/stats', () => {
  it('answers 401 without a session', async () => {
    const res = await call('GET', '/app/projects/stats');
    expect(res.status).toBe(401);
  });

  it('returns the counts of the caller own projects, not a project detail', async () => {
    const lead = await f.user({ role: 'project_manager' });
    const me = await f.user();
    await f.project({ lead, members: [[me, 'member']] });
    await f.project({ lead, members: [[me, 'member']], status: 'completed' });
    auth.as(me);
    const res = await call('GET', '/app/projects/stats?scope=all');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ total: 2, active: 1, completed: 1, attention: 0 });
  });

  it('rejects an unknown scope with 422', async () => {
    const me = await f.user();
    auth.as(me);
    const res = await call('GET', '/app/projects/stats?scope=everyone');
    expect(res.status).toBe(422);
  });
});
