/**
 * The minutes badge (05-events #10): its state from the note status, and the N of
 * "Dikonfirmasi (N tugas)" counted from confirmed task outcomes in the list page query itself
 * (no extra round trip) and in the detail read.
 */
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import type { Principal } from '../../server/access/types';
import { db } from '../../server/db';
import { eventOutcome } from '../../server/db/schema';
import type { EventClock, ListEventsResult } from '../../server/event/events.dto';
import { noteBadge, noteBadgeState } from '../../server/event/events.note-badge';
import { getEvent, listEvents } from '../../server/event/events.query';
import type { EventOutcomeKind, EventOutcomeStatus } from '../../server/pm/enums';
import { toPrincipal } from '../../server/project/membership.query';
import { createCleaner } from '../support/cleanup';
import { ATLAS_NOW } from '../support/clock';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';
import { countQueries } from '../support/query-count';
import { createEventFactory } from './factory.event';

describe('noteBadge', () => {
  it('shows "no minutes yet" only when there is no document at all', () => {
    expect(noteBadgeState(null)).toBe('none');
    expect(noteBadgeState('draft')).toBe('draft');
    expect(noteBadgeState('waiting_confirm')).toBe('waiting_confirm');
    expect(noteBadgeState('confirmed')).toBe('confirmed');
  });

  it('carries the confirmed task count with the state', () => {
    expect(noteBadge(null, 0)).toEqual({ state: 'none', tasks: 0 });
    expect(noteBadge('confirmed', 2)).toEqual({ state: 'confirmed', tasks: 2 });
  });
});

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'enbadge' });
const events = createEventFactory({ tag: 'enbadge-e', now: () => ATLAS_NOW });

afterAll(async () => {
  await events.flush();
  await cleaner.flushAll();
});

const clock: EventClock = { now: ATLAS_NOW, today: '2026-10-07', timeZone: 'Asia/Jakarta' };
const principal = (u: TestUser): Principal => toPrincipal({ user: u, role: u.role });

let lead: TestUser;
let project: TestProject;
let counted = '';
let empty = '';

const outcome = (
  eventId: string,
  kind: EventOutcomeKind,
  status: EventOutcomeStatus,
  i: number,
  taskId: string | null = null,
) => ({
  eventId,
  kind,
  status,
  position: i,
  text: `Hasil ${i}`, // test-only
  taskId,
  confirmedAt: status === 'confirmed' ? ATLAS_NOW : null,
});

beforeAll(async () => {
  await cleaner.shared(async () => {
    lead = await f.user({ role: 'project_manager' });
    project = await f.project({ lead });
  });
  counted = (
    await events.event({ project, creator: lead, note: { body: 'Rapat.', status: 'confirmed' } })
  ).id;
  empty = (await events.event({ project, creator: lead, startsInMin: 90 })).id;
  const [a, b] = await cleaner.shared(() =>
    Promise.all([f.task({ project, title: 'Badge A' }), f.task({ project, title: 'Badge B' })]),
  );
  if (!a || !b) throw new Error('badge fixture tasks were not created');
  // Two confirmed tasks count; a draft task, a discarded task, a confirmed decision and a confirmed
  // task outcome whose task was purged (task_id nulled) do not.
  await db
    .insert(eventOutcome)
    .values([
      outcome(counted, 'task', 'confirmed', 0, a.id),
      outcome(counted, 'task', 'confirmed', 1, b.id),
      outcome(counted, 'task', 'confirmed', 5),
      outcome(counted, 'task', 'draft', 2),
      outcome(counted, 'task', 'discarded', 3),
      outcome(counted, 'decision', 'confirmed', 4),
    ]);
});

function items(res: ListEventsResult) {
  if (!res.ok) throw new Error(`list refused with ${res.code}`);
  return res.items;
}

describe('noteTasks on the list and the detail', () => {
  it('counts only confirmed task outcomes per list row, within the three-query budget', async () => {
    const counter = countQueries();
    const list = items(
      await listEvents(principal(lead), { projectId: project.id }, clock, counter.exec),
    );
    const byId = new Map(list.map((i) => [i.id, i]));
    expect(byId.get(counted)).toMatchObject({ noteStatus: 'confirmed', noteTasks: 2 });
    expect(byId.get(empty)).toMatchObject({ noteStatus: null, noteTasks: 0 });
    expect(counter.queries).toHaveLength(3);
  });

  it('ships the same count on the detail', async () => {
    const res = await getEvent(principal(lead), counted);
    if (!res.ok) throw new Error(`detail refused with ${res.code}`);
    expect(res.event.noteTasks).toBe(2);
    const none = await getEvent(principal(lead), empty);
    expect(none.ok && none.event.noteTasks).toBe(0);
  });
});
