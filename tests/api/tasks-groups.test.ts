/**
 * `GET /api/app/tasks/groups` (TD-03): the first page of several "Tugas saya" schedule groups in
 * one request, each exactly what `GET /tasks?due=<group>` answers, so the grouped view costs one
 * request per mount or refresh instead of one per group.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { call, expectApiError, type Json, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'tgrp' });

beforeEach(() => {
  auth.as(null);
  resetApiLimiters();
});
afterAll(() => cleaner.flushAll());

const PATH = '/app/tasks/groups';
const PAST = '2020-01-0'; // test-only: always overdue
const FAR = '2099-01-0'; // test-only: always "Nanti"
let me: TestUser;

beforeAll(async () => {
  await cleaner.shared(async () => {
    me = await f.user();
    const p = await f.project({ lead: me });
    await f.tasks(p, 3, (i) => ({ assignee: me, due: `${PAST}${i + 1}` }));
    await f.tasks(p, 2, (i) => ({ assignee: me, due: `${FAR}${i + 1}` }));
    await f.tasks(p, 1, () => ({ assignee: me, due: null }));
  });
});

const ids = (page: Json) => (page.items as Json[]).map((i) => i.id);

describe('GET /tasks/groups', () => {
  it('answers 401 without a session', async () => {
    expectApiError(await call('GET', `${PATH}?groups=overdue`), 401, 'UNAUTHORIZED');
  });

  it('answers each group exactly like GET /tasks?due=<group>, cursor included', async () => {
    auth.as(me);
    const res = await call('GET', `${PATH}?groups=overdue&groups=later&groups=none&limit=2`);
    expect(res.status).toBe(200);
    for (const group of ['overdue', 'later', 'none']) {
      const one = await call('GET', `/app/tasks?due=${group}&limit=2`);
      expect({ group, ids: ids(res.body.pages[group]) }).toEqual({ group, ids: ids(one.body) });
      expect(res.body.pages[group].nextCursor).toBe(one.body.nextCursor);
    }
    expect(ids(res.body.pages.overdue)).toHaveLength(2);
    expect(res.body.pages.overdue.nextCursor).not.toBeNull();
    expect(res.body.caps.createTask).toBe(true);
  });

  it('answers only the groups asked for, an empty one as an empty page', async () => {
    auth.as(me);
    const res = await call('GET', `${PATH}?groups=today`);
    expect(Object.keys(res.body.pages)).toEqual(['today']);
    expect(res.body.pages.today).toEqual({ items: [], nextCursor: null });
  });

  it('refuses a missing or unknown group with 422', async () => {
    auth.as(me);
    expect((await call('GET', PATH)).status).toBe(422);
    expect((await call('GET', `${PATH}?groups=kemarin`)).status).toBe(422);
  });
});
