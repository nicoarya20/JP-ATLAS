/**
 * `GET /api/app/tasks/people` (T-06): the Orang filter of the Tugas page searches on the server with
 * the Team rule (like `GET /events/people`), instead of the first 50 accounts that only people who
 * may create projects got. A Member finds teammates; an Admin anyone active.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import { db } from '../../server/db';
import { project as projectTable } from '../../server/db/schema';
import { TASK_PEOPLE_LIMIT_MAX } from '../../server/task/task-people.query';
import { call, expectApiError, type Json, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'tpeop' });

beforeEach(() => {
  auth.as(null);
  resetApiLimiters();
});
afterAll(() => cleaner.flushAll());

const PATH = '/app/tasks/people';
const TAG = 'tpeop'; // test-only: every name below starts with it, so `q` narrows to this file's people
const names = (res: Json) => (res.body.items as Json[]).map((i) => i.name).sort();

let lead: TestUser;
let mate: TestUser;
let watcher: TestUser;
let stranger: TestUser;
let trashedOnly: TestUser;
let banned: TestUser;
let admin: TestUser;

beforeAll(async () => {
  await cleaner.shared(async () => {
    const u = (name: string, over: Parameters<typeof f.user>[0] = {}) =>
      f.user({ name: `${TAG} ${name}`, ...over });
    [lead, mate, watcher, stranger, trashedOnly, banned, admin] = await Promise.all([
      u('Lia'),
      u('Mira'),
      u('Wawan'),
      u('Sari'),
      u('Tono'),
      u('Bani', { banned: true }),
      u('Adi', { role: 'admin' }),
    ]);
    await f.project({
      lead,
      members: [
        [mate, 'member'],
        [watcher, 'viewer'],
        [banned, 'member'],
      ],
    });
    await f.project({ lead: stranger });
    const gone = await f.project({ lead: trashedOnly, members: [[mate, 'member']] });
    await db
      .update(projectTable)
      .set({ deletedAt: new Date(), deletedBy: trashedOnly.id })
      .where(eq(projectTable.id, gone.id));
  });
});

describe('GET /tasks/people', () => {
  it('answers 401 without a session', async () => {
    expectApiError(await call('GET', `${PATH}?q=${TAG}`), 401, 'UNAUTHORIZED');
  });

  it('is not swallowed by GET /tasks/:ref', async () => {
    auth.as(mate);
    const res = await call('GET', `${PATH}?q=${TAG}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it('gives a Member the teammates of their projects, without themselves (offered as "Saya")', async () => {
    auth.as(mate);
    const res = await call('GET', `${PATH}?q=${TAG}`);
    expect(names(res)).toEqual([lead.name, watcher.name]);
  });

  it('gives a Pemantau the people of the project they watch', async () => {
    auth.as(watcher);
    expect(names(await call('GET', `${PATH}?q=${TAG}`))).toEqual([lead.name, mate.name]);
  });

  it('leaves out banned accounts, other projects and projects in the Trash', async () => {
    auth.as(mate);
    const res = await call('GET', `${PATH}?q=${TAG}`);
    expect(names(res)).not.toContain(banned.name);
    expect(names(res)).not.toContain(stranger.name);
    expect(names(res)).not.toContain(trashedOnly.name);
  });

  it('gives an Admin anyone active, banned accounts still left out', async () => {
    auth.as(admin);
    expect(names(await call('GET', `${PATH}?q=${TAG}`))).toEqual(
      [lead.name, mate.name, stranger.name, trashedOnly.name, watcher.name].sort(),
    );
  });

  it('searches by part of the name and returns only id and name (Q8)', async () => {
    auth.as(admin);
    const res = await call('GET', `${PATH}?q=${encodeURIComponent(`${TAG} mi`)}`);
    expect(res.body.items).toEqual([{ id: mate.id, name: mate.name }]);
  });

  it('adds the person already chosen with include=, even when the search leaves them out', async () => {
    auth.as(mate);
    const res = await call(
      'GET',
      `${PATH}?q=${encodeURIComponent(`${TAG} wa`)}&include=${lead.id}`,
    );
    expect(names(res)).toEqual([lead.name, watcher.name].sort());
  });

  it('never reveals a hidden person through include=', async () => {
    auth.as(mate);
    const res = await call(
      'GET',
      `${PATH}?q=${encodeURIComponent(`${TAG} wa`)}&include=${stranger.id}`,
    );
    expect(names(res)).toEqual([watcher.name]);
  });

  it('clamps the limit instead of refusing it', async () => {
    auth.as(admin);
    const one = await call('GET', `${PATH}?q=${TAG}&limit=1`);
    expect(one.body.items).toHaveLength(1);
    const many = await call('GET', `${PATH}?limit=${TASK_PEOPLE_LIMIT_MAX * 10}`);
    expect(many.status).toBe(200);
    expect(many.body.items.length).toBeLessThanOrEqual(TASK_PEOPLE_LIMIT_MAX);
  });
});
