/**
 * H-I8: the events list says which rows have minutes (and their status) from the page query
 * itself — no extra round trip per row — and never ships the minutes' text.
 */
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import type { Principal } from '../../server/access/types';
import type { EventClock, ListEventsResult } from '../../server/event/events.dto';
import { listEvents } from '../../server/event/events.query';
import { toPrincipal } from '../../server/project/membership.query';
import { createCleaner } from '../support/cleanup';
import { ATLAS_NOW } from '../support/clock';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';
import { countQueries } from '../support/query-count';
import { createEventFactory } from './factory.event';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'enote' });
const events = createEventFactory({ tag: 'enote-e', now: () => ATLAS_NOW });

afterAll(async () => {
  await events.flush();
  await cleaner.flushAll();
});

const clock: EventClock = { now: ATLAS_NOW, today: '2026-10-07', timeZone: 'Asia/Jakarta' };
const principal = (u: TestUser): Principal => toPrincipal({ user: u, role: u.role });
const SECRET_TEXT = 'Keputusan rahasia rapat'; // test-only

function items(res: ListEventsResult) {
  if (!res.ok) throw new Error(`list refused with ${res.code}`);
  return res.items;
}

let lead: TestUser;
let project: TestProject;
const ids: Record<'none' | 'draft' | 'confirmed' | 'cleared', string> = {
  none: '',
  draft: '',
  confirmed: '',
  cleared: '',
};

beforeAll(async () => {
  await cleaner.shared(async () => {
    lead = await f.user({ role: 'project_manager' });
    project = await f.project({ lead });
  });
  const at = (startsInMin: number, note: { body: string; status?: 'draft' | 'confirmed' } | null) =>
    events.event({ project, creator: lead, startsInMin, note });
  ids.none = (await at(30, null)).id;
  ids.draft = (await at(60, { body: SECRET_TEXT, status: 'draft' })).id;
  ids.confirmed = (await at(90, { body: SECRET_TEXT, status: 'confirmed' })).id;
  // An empty save clears the minutes but keeps the row: whitespace is not minutes.
  ids.cleared = (await at(120, { body: '  \n ', status: 'draft' })).id;
});

describe('minutes mark on the events list', () => {
  it('reports hasNote and the status per row', async () => {
    const list = items(await listEvents(principal(lead), { projectId: project.id }, clock));
    const byId = new Map(list.map((i) => [i.id, i]));
    expect(byId.get(ids.none)).toMatchObject({ hasNote: false, noteStatus: null });
    expect(byId.get(ids.draft)).toMatchObject({ hasNote: true, noteStatus: 'draft' });
    expect(byId.get(ids.confirmed)).toMatchObject({ hasNote: true, noteStatus: 'confirmed' });
    expect(byId.get(ids.cleared)).toMatchObject({ hasNote: false, noteStatus: 'draft' });
  });

  it('never ships the minutes text in a list page', async () => {
    const res = await listEvents(principal(lead), { projectId: project.id }, clock);
    expect(JSON.stringify(res)).not.toContain(SECRET_TEXT);
  });

  it('keeps the three-query budget with minutes on the page (no N+1)', async () => {
    const counter = countQueries();
    const list = items(
      await listEvents(principal(lead), { projectId: project.id }, clock, counter.exec),
    );
    expect(list.filter((i) => i.hasNote)).toHaveLength(2);
    expect(counter.queries).toHaveLength(3);
  });
});
