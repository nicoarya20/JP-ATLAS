/**
 * Who sees and changes the meeting outcomes across roles and events (05-events #8 #18): names stay
 * inside the project (assignees only for editors, created tasks only for project readers), an
 * outcome id of another event is a 404, and Admin or the project lead may confirm an event someone
 * else created.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import { db } from '../../server/db';
import { task } from '../../server/db/schema';
import { createEventFactory } from '../event/factory.event';
import { expectApiError, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';
import { seedOutcomes, send } from './events-outcomes.harness';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evac' });
const events = createEventFactory({ tag: 'evac-t', now: () => new Date() });

let lead: TestUser;
let host: TestUser;
let watcher: TestUser;
let admin: TestUser;
let stranger: TestUser;
let project: TestProject;

beforeAll(async () => {
  await cleaner.shared(async () => {
    lead = await f.user({ role: 'project_manager' });
    host = await f.user();
    watcher = await f.user();
    admin = await f.user({ role: 'admin' });
    stranger = await f.user();
    project = await f.project({
      lead,
      members: [
        [host, 'member'],
        [watcher, 'viewer'],
      ],
    });
  });
});
beforeEach(() => {
  auth.as(null);
  resetApiLimiters();
});
afterEach(async () => {
  await events.flush();
  await cleaner.flushTest();
});
afterAll(async () => {
  await events.flush();
  await cleaner.flushAll();
});

const tag = () => `evac-${crypto.randomUUID().slice(0, 8)}`; // test-only
// `stranger` is a guest of the meeting but not a member of its project.
const newEvent = () =>
  events.event({ creator: host, project, guests: [stranger, watcher], note: { body: 'Rapat.' } });

/** Confirms two task outcomes as `who`; tracks the created tasks for the per-test sweep. */
async function confirmAs(who: TestUser, eventId: string, t: string) {
  const { revision } = await seedOutcomes(eventId, [{ text: `${t} A` }, { text: `${t} B` }]);
  auth.as(who);
  const r = await send('POST', `/${eventId}/outcomes/confirm`, { revision });
  const made = await db.select({ id: task.id }).from(task).where(eq(task.projectId, project.id));
  for (const row of made) cleaner.track('task', row.id);
  return r;
}

describe('names stay inside the project', () => {
  it('gives a guest from outside the project the count, not the task names or the people', async () => {
    const e = await newEvent();
    expect((await confirmAs(host, e.id, tag())).status).toBe(200);
    auth.as(stranger);
    const r = await send('GET', `/${e.id}/outcomes`);
    expect(r.status).toBe(200);
    expect(r.body.createdTasks).toEqual([]);
    expect(r.body.createdTaskCount).toBe(2);
    expect(r.body.assignees).toEqual([]);
  });

  it('shows a project viewer the created tasks but not the assignee list', async () => {
    const e = await newEvent();
    const t = tag();
    expect((await confirmAs(host, e.id, t)).status).toBe(200);
    auth.as(watcher);
    const r = await send('GET', `/${e.id}/outcomes`);
    expect(r.body.createdTasks.map((x: { title: string }) => x.title)).toEqual([
      `${t} A`,
      `${t} B`,
    ]);
    expect(r.body.createdTaskCount).toBe(2);
    expect(r.body.assignees).toEqual([]);
  });

  it('keeps the assignee list for whoever may edit', async () => {
    const e = await newEvent();
    await seedOutcomes(e.id, [{ text: 'Tugas A' }]);
    auth.as(host);
    const ids = (await send('GET', `/${e.id}/outcomes`)).body.assignees.map(
      (p: { id: string }) => p.id,
    );
    expect(ids).toEqual(expect.arrayContaining([lead.id, host.id]));
  });
});

describe('outcomes across events and roles', () => {
  it('answers 404 to a PATCH naming an outcome of another event', async () => {
    const e = await newEvent();
    const other = await newEvent();
    const { ids } = await seedOutcomes(other.id, [{ text: 'Milik acara lain' }]);
    auth.as(host);
    expectApiError(
      await send('PATCH', `/${e.id}/outcomes/${ids[0]}`, { text: 'X' }),
      404,
      'NOT_FOUND',
    );
  });

  it.each([
    ['an Admin who did not create the event', () => admin],
    ["the project lead on someone else's event", () => lead],
  ])('lets %s confirm', async (_label, who) => {
    const e = await newEvent();
    const r = await confirmAs(who(), e.id, tag());
    expect(r.status).toBe(200);
    expect(r.body.createdTasks).toHaveLength(2);
    expect(r.body.note.status).toBe('confirmed');
  });
});
