/**
 * `POST /api/app/events/:id/outcomes/confirm` (05-events #8 #18): draft task outcomes become tasks
 * of the event's project all or nothing, a racing second confirm replays instead of duplicating,
 * and the refusals (stale revision, viewer creator, project in the Trash) create nothing.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../../server/db';
import {
  notification,
  projectMember,
  project as projectTable,
  task,
  taskActivity,
} from '../../server/db/schema';
import { createEventFactory } from '../event/factory.event';
import { expectApiError, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';
import { outcomeRows, seedOutcomes, send } from './events-outcomes.harness';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evcf' });
const events = createEventFactory({ tag: 'evcf-t', now: () => new Date() });

let lead: TestUser;
let host: TestUser;
let worker: TestUser;
let watcher: TestUser;
let project: TestProject;

beforeAll(async () => {
  await cleaner.shared(async () => {
    lead = await f.user({ role: 'project_manager' });
    host = await f.user();
    worker = await f.user();
    watcher = await f.user();
    project = await f.project({
      lead,
      members: [
        [host, 'member'],
        [worker, 'member'],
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

const tag = () => `evcf-${crypto.randomUUID().slice(0, 8)}`; // test-only
const newEvent = (extra: Partial<Parameters<typeof events.event>[0]> = {}) =>
  events.event({ creator: host, project, note: { body: 'Notulensi rapat.' }, ...extra });

/** Tasks whose title starts with `prefix`, tracked so the per-test sweep removes them. */
async function tasksTitled(prefix: string) {
  const rows = await db.select().from(task).where(eq(task.projectId, project.id));
  const mine = rows.filter((t) => t.title.startsWith(prefix));
  for (const t of mine) cleaner.track('task', t.id);
  return mine;
}

describe('POST /:id/outcomes/confirm', () => {
  it('creates exactly the draft tasks, with origin and assignment cards, and closes the minutes', async () => {
    const t = tag();
    const e = await newEvent();
    const { ids, revision } = await seedOutcomes(e.id, [
      {
        text: `${t} A`,
        assigneeId: worker.id,
        dueDate: '2026-12-10',
        evidenceQuote: 'Budi siapkan A',
      },
      { text: `${t} B` },
      { kind: 'decision', text: 'Rilis Jumat' },
      { text: `${t} C`, status: 'discarded' },
    ]);
    auth.as(host);
    const r = await send('POST', `/${e.id}/outcomes/confirm`, { revision });
    expect(r.status).toBe(200);
    expect(r.body.replayed).toBe(false);
    expect(r.body.note.status).toBe('confirmed');
    expect(r.body.createdTasks.map((x: { title: string }) => x.title)).toEqual([
      `${t} A`,
      `${t} B`,
    ]);

    const made = await tasksTitled(t);
    expect(made).toHaveLength(2);
    const a = made.find((x) => x.title === `${t} A`);
    const b = made.find((x) => x.title === `${t} B`);
    expect(a).toMatchObject({ assigneeId: worker.id, dueDate: '2026-12-10' });
    expect(a?.description).toBe('Dari notulensi: “Budi siapkan A”');
    expect(b).toMatchObject({ assigneeId: null, dueDate: null, description: null });

    const [act] = await db
      .select()
      .from(taskActivity)
      .where(eq(taskActivity.taskId, a?.id ?? ''));
    expect(act?.payload).toMatchObject({
      origin: { eventId: e.id, eventTitle: e.title, confirmedByName: host.name },
    });
    const cards = await db
      .select()
      .from(notification)
      .where(and(eq(notification.refId, a?.id ?? ''), eq(notification.kind, 'task_assigned')));
    expect(cards.map((c) => c.recipientId)).toEqual([worker.id]);

    const rows = await outcomeRows(e.id);
    expect(rows.map((x) => x.status)).toEqual(['confirmed', 'confirmed', 'confirmed', 'discarded']);
    expect(rows[0]?.taskId).toBe(a?.id ?? null);
    expect(rows[2]?.taskId).toBeNull();
    expect(rows.every((x) => x.status !== 'confirmed' || x.confirmedBy === host.id)).toBe(true);
    expect(ids).toHaveLength(4);

    const read = await send('GET', `/${e.id}/outcomes`);
    expect(read.body.createdTasks).toHaveLength(2);
    expect(read.body.can).toMatchObject({ confirm: false, edit: false });
    expect(read.body.can.reasons.confirm).toBe('WRONG_STATE');

    const patch = await send('PATCH', `/${e.id}/outcomes/${ids[1]}`, { text: 'Lagi' });
    expectApiError(patch, 409, 'WRONG_STATE');
  });

  it('creates the tasks once when two confirms race; the second replays', async () => {
    const t = tag();
    const e = await newEvent();
    const { revision } = await seedOutcomes(e.id, [{ text: `${t} A` }, { text: `${t} B` }]);
    auth.as(host);
    const path = `/${e.id}/outcomes/confirm`;
    const [one, two] = await Promise.all([
      send('POST', path, { revision }),
      send('POST', path, { revision }),
    ]);
    expect([one.status, two.status]).toEqual([200, 200]);
    expect([one.body.replayed, two.body.replayed].sort()).toEqual([false, true]);
    expect(one.body.createdTasks).toEqual(two.body.createdTasks);
    expect(await tasksTitled(t)).toHaveLength(2);
  });

  it('rolls everything back when one assignee left the project', async () => {
    const t = tag();
    const leaver = await f.user();
    await db
      .insert(projectMember)
      .values({ projectId: project.id, userId: leaver.id, role: 'member' });
    const e = await newEvent();
    const { ids, revision } = await seedOutcomes(e.id, [
      { text: `${t} A`, assigneeId: worker.id },
      { text: `${t} B`, assigneeId: leaver.id },
    ]);
    await db
      .delete(projectMember)
      .where(and(eq(projectMember.projectId, project.id), eq(projectMember.userId, leaver.id)));
    auth.as(host);
    const r = await send('POST', `/${e.id}/outcomes/confirm`, { revision });
    expectApiError(r, 422, 'VALIDATION');
    expect(r.body.outcomeId).toBe(ids[1]);
    expect(await tasksTitled(t)).toHaveLength(0);
    expect((await outcomeRows(e.id)).map((x) => x.status)).toEqual(['draft', 'draft']);
    const read = await send('GET', `/${e.id}/outcomes`);
    expect(read.body.note.status).toBe('waiting_confirm');
  });

  it('answers OUTCOMES_CHANGED with fresh data for a stale revision', async () => {
    const t = tag();
    const e = await newEvent();
    const { ids, revision } = await seedOutcomes(e.id, [{ text: `${t} A` }]);
    auth.as(lead);
    const edit = await send('PATCH', `/${e.id}/outcomes/${ids[0]}`, { text: `${t} A2` });
    expect(edit.body.revision).toBe(revision + 1);
    const r = await send('POST', `/${e.id}/outcomes/confirm`, { revision });
    expectApiError(r, 409, 'OUTCOMES_CHANGED');
    expect(r.body.items[0].text).toBe(`${t} A2`);
    expect(r.body.note.revision).toBe(revision + 1);
    expect(await tasksTitled(t)).toHaveLength(0);
  });

  it('refuses a creator who is only a viewer of the project', async () => {
    const t = tag();
    const e = await newEvent({ creator: watcher });
    const { revision } = await seedOutcomes(e.id, [{ text: `${t} A` }]);
    auth.as(watcher);
    const r = await send('POST', `/${e.id}/outcomes/confirm`, { revision });
    expect(r.status).toBe(403);
    expect(await tasksTitled(t)).toHaveLength(0);
  });

  it('refuses while the project is in the Trash', async () => {
    const t = tag();
    const p = await f.project({ lead, members: [[host, 'member']] });
    const e = await newEvent({ project: p });
    const { revision } = await seedOutcomes(e.id, [{ text: `${t} A` }]);
    await db
      .update(projectTable)
      .set({ deletedAt: new Date(), deletedBy: lead.id })
      .where(eq(projectTable.id, p.id));
    auth.as(host);
    const r = await send('POST', `/${e.id}/outcomes/confirm`, { revision });
    expectApiError(r, 409, 'PROJECT_IN_TRASH');
    const left = await db
      .select()
      .from(task)
      .where(inArray(task.projectId, [p.id]));
    expect(left).toHaveLength(0);
  });

  it('refuses before the outcomes were extracted', async () => {
    const e = await newEvent();
    auth.as(host);
    expectApiError(
      await send('POST', `/${e.id}/outcomes/confirm`, { revision: 0 }),
      409,
      'WRONG_STATE',
    );
  });
});
