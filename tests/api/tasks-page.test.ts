/**
 * Numbered paging of `GET /app/tasks` (Tampilan Tugas V1): `page` answers `total` and `page` from
 * the same query, keyset paging without `page` is unchanged (the mobile app reads it), `page` with
 * `cursor` is refused, and every list item carries `startDate` for the Gantt view.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { TASK_PAGE_NUMBER_MAX } from '../../server/api/app-tasks.schema';
import { call, expectApiError, type Json } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'tskpage' });
beforeEach(() => auth.as(null));
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

const BASE = '/app/tasks';
const ids = (body: Json): string[] => body.items.map((i: Json) => i.id);

/** Five tasks of mine due on five days (sorted by due, that is their order), plus one of someone else. */
async function five() {
  const lead = await f.user({ role: 'project_manager' });
  const me = await f.user();
  const proj = await f.project({ lead, members: [[me, 'member']] });
  const mine = await f.tasks(proj, 5, (i) => ({ assignee: me, due: `2030-03-0${i + 1}` }));
  await f.task({ project: proj, assignee: lead });
  return { me, proj, mine };
}

describe('GET /app/tasks?page=', () => {
  it('answers one numbered page with the total of every matching row and no cursor', async () => {
    const { me, mine } = await five();
    auth.as(me);
    const res = await call('GET', `${BASE}?page=1&limit=2`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['caps', 'items', 'nextCursor', 'page', 'total']);
    expect(res.body).toMatchObject({ total: 5, page: 1, nextCursor: null });
    expect(ids(res.body)).toEqual(mine.slice(0, 2).map((t) => t.id));
  });

  it('walks every page in the keyset order without duplicates or gaps', async () => {
    const { me } = await five();
    auth.as(me);
    const keyset = ids((await call('GET', `${BASE}?limit=10`)).body);
    const seen: string[] = [];
    for (const page of [1, 2, 3]) {
      const res = await call('GET', `${BASE}?page=${page}&limit=2`);
      expect(res.body.total).toBe(5);
      expect(res.body.page).toBe(page);
      seen.push(...ids(res.body));
    }
    expect(seen).toEqual(keyset);
  });

  it('counts only what the filters let through', async () => {
    const { me, proj } = await five();
    const done = await f.task({ project: proj, assignee: me, status: 'done' });
    auth.as(me);
    const res = await call('GET', `${BASE}?page=1&status=done`);
    expect(res.body).toMatchObject({ total: 1, page: 1 });
    expect(ids(res.body)).toEqual([done.id]);
  });

  it('keeps the total on a page past the last row, and answers 0 when nothing matches', async () => {
    const { me } = await five();
    auth.as(me);
    const past = await call('GET', `${BASE}?page=4&limit=2`);
    expect(past.status).toBe(200);
    expect(past.body).toMatchObject({ items: [], total: 5, page: 4, nextCursor: null });
    const none = await call('GET', `${BASE}?page=1&q=tidak-ada-yang-cocok`);
    expect(none.body).toMatchObject({ items: [], total: 0, page: 1 });
  });

  it('refuses page together with cursor with 400 PAGE_WITH_CURSOR', async () => {
    const { me } = await five();
    auth.as(me);
    const first = await call('GET', `${BASE}?limit=2`);
    const cursor = encodeURIComponent(first.body.nextCursor);
    expectApiError(await call('GET', `${BASE}?page=2&cursor=${cursor}`), 400, 'PAGE_WITH_CURSOR');
  });

  it.each([
    ['zero', '0'],
    ['a fraction', '1.5'],
    ['text', 'dua'],
    ['a page past the maximum', String(TASK_PAGE_NUMBER_MAX + 1)],
  ])('rejects %s as the page with the uniform 422', async (_label, page) => {
    auth.as(await f.user());
    expectApiError(await call('GET', `${BASE}?page=${page}`), 422, 'VALIDATION');
  });
});

describe('GET /app/tasks without page', () => {
  it('keeps the keyset shape: no total, no page, a cursor while rows remain', async () => {
    const { me } = await five();
    auth.as(me);
    const res = await call('GET', `${BASE}?limit=2`);
    expect(Object.keys(res.body).sort()).toEqual(['caps', 'items', 'nextCursor']);
    expect(typeof res.body.nextCursor).toBe('string');
  });
});

describe('startDate on list items', () => {
  it('carries the start date, or null, in the keyset and the numbered list', async () => {
    const me = await f.user();
    const proj = await f.project({ lead: await f.user(), members: [[me, 'member']] });
    const dated = await f.task({
      project: proj,
      assignee: me,
      start: '2030-04-01',
      due: '2030-04-09',
    });
    const plain = await f.task({ project: proj, assignee: me });
    auth.as(me);
    for (const qs of ['', '?page=1']) {
      const items: Json[] = (await call('GET', `${BASE}${qs}`)).body.items;
      expect(items.find((i) => i.id === dated.id)?.startDate).toBe('2030-04-01');
      expect(items.find((i) => i.id === plain.id)?.startDate).toBeNull();
    }
  });
});
