/**
 * Meeting outcomes: the review read (`GET /:id/outcomes`), AI extraction (`POST /:id/outcomes/extract`)
 * and one-item edits (`PATCH /:id/outcomes/:outcomeId`), 05-events #8 #9 #18. The provider call is
 * stubbed with `spyOn` on the service export; the confirm flow has its own suite.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { eq } from 'drizzle-orm';
import { AiQuotaError } from '../../server/ai/ai.quota';
import { MEETING_AI_RATE_MAX } from '../../server/ai/meeting.limits';
import type { ExtractResult } from '../../server/ai/meeting-outcomes.service';
import * as outcomesAi from '../../server/ai/meeting-outcomes.service';
import { meetingAiLimiter } from '../../server/ai/meeting-photo.service';
import { db } from '../../server/db';
import { event, eventNote, eventOutcome } from '../../server/db/schema';
import { logger } from '../../server/logger';
import { createEventFactory } from '../event/factory.event';
import { call, expectApiError, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';
import { outcomeRows, seedOutcomes, send } from './events-outcomes.harness';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evoc' });
const events = createEventFactory({ tag: 'evoc-t', now: () => new Date() });
const ai = spyOn(outcomesAi, 'extractOutcomes');

const SECRET = 'Rahasia-Budi-123'; // test-only: must never reach a log line
const drafts: ExtractResult = {
  ok: true,
  items: [
    {
      kind: 'task',
      text: `Siapkan laporan ${SECRET}`,
      evidenceQuote: null,
      assigneeId: null,
      assigneeHeard: 'Budi',
      dueDate: null,
    },
    {
      kind: 'decision',
      text: 'Rilis hari Jumat',
      evidenceQuote: null,
      assigneeId: null,
      assigneeHeard: null,
      dueDate: null,
    },
  ],
};

let lead: TestUser;
let host: TestUser;
let other: TestUser;
let watcher: TestUser;
let admin: TestUser;
let outsider: TestUser;
let project: TestProject;

beforeAll(async () => {
  await cleaner.shared(async () => {
    lead = await f.user({ role: 'project_manager' });
    host = await f.user();
    other = await f.user();
    watcher = await f.user();
    admin = await f.user({ role: 'admin' });
    outsider = await f.user();
    project = await f.project({
      lead,
      members: [
        [host, 'member'],
        [other, 'member'],
        [watcher, 'viewer'],
      ],
    });
  });
});
beforeEach(() => {
  auth.as(null);
  resetApiLimiters();
  meetingAiLimiter.reset();
  ai.mockReset();
  ai.mockImplementation(async () => drafts);
});
afterEach(() => events.flush());
afterAll(async () => {
  ai.mockRestore();
  await events.flush();
  await cleaner.flushAll();
});

const NOTE = `Budi menyiapkan laporan. ${SECRET}`; // test-only
const newEvent = (extra: Partial<Parameters<typeof events.event>[0]> = {}) =>
  events.event({ creator: host, project, guests: [other], note: { body: NOTE }, ...extra });

async function noteOf(id: string) {
  auth.as(host);
  const r = await send('GET', `/${id}/outcomes`);
  return r.body.note as { updatedAt: string; revision: number; status: string; stale: boolean };
}

describe('GET /:id/outcomes', () => {
  it('answers 401 without a session and 404 to an outsider', async () => {
    const e = await newEvent();
    expectApiError(await send('GET', `/${e.id}/outcomes`), 401, 'UNAUTHORIZED');
    auth.as(outsider);
    expectApiError(await send('GET', `/${e.id}/outcomes`), 404, 'NOT_FOUND');
  });

  it('returns the review shape, discarded items included, and workers as assignees', async () => {
    const e = await newEvent();
    await seedOutcomes(e.id, [
      { text: 'Tugas A', assigneeId: other.id, dueDate: '2020-01-01' },
      { text: 'Tugas B', status: 'discarded' },
    ]);
    auth.as(host);
    const r = await send('GET', `/${e.id}/outcomes`);
    expect(r.status).toBe(200);
    expect(r.body.note).toMatchObject({ status: 'waiting_confirm', revision: 0, stale: false });
    expect(typeof r.body.note.updatedAt).toBe('string');
    expect(r.body.items.map((i: { text: string }) => i.text)).toEqual(['Tugas A', 'Tugas B']);
    expect(r.body.items[0]).toMatchObject({
      assignee: { id: other.id },
      dueWarning: 'past',
      status: 'draft',
    });
    expect(r.body.items[1].status).toBe('discarded');
    expect(r.body.createdTasks).toEqual([]);
    const ids = r.body.assignees.map((p: { id: string }) => p.id);
    expect(ids).toEqual(expect.arrayContaining([lead.id, host.id, other.id]));
    expect(ids).not.toContain(watcher.id);
    expect(Object.keys(r.body.assignees[0]).sort()).toEqual(['id', 'name']);
    expect(r.body.waitingFor).toMatchObject({ id: host.id });
    expect(r.body.can).toEqual({ extract: true, edit: true, confirm: true, reasons: {} });
  });

  it('gives each role its own can', async () => {
    const e = await newEvent();
    await seedOutcomes(e.id, [{ text: 'Tugas A' }]);
    for (const u of [lead, admin]) {
      auth.as(u);
      const r = await send('GET', `/${e.id}/outcomes`);
      expect(r.body.can).toMatchObject({ extract: true, edit: true, confirm: true });
    }
    auth.as(other);
    const guest = await send('GET', `/${e.id}/outcomes`);
    // Re-sorting would replace the open draft, which needs the confirm right (guest: no).
    expect(guest.body.can).toMatchObject({ extract: false, edit: false, confirm: false });
    expect(guest.body.can.reasons).toMatchObject({
      extract: 'NOT_MANAGER',
      edit: 'NOT_MANAGER',
      confirm: 'NOT_MANAGER',
    });
    expect(guest.body.assignees).toEqual([]);
    expect(guest.body.waitingFor).toMatchObject({ id: host.id });
  });

  it('waits on the project lead when the creator is only a viewer there', async () => {
    const e = await newEvent({ creator: watcher });
    auth.as(watcher);
    const r = await send('GET', `/${e.id}/outcomes`);
    expect(r.body.waitingFor).toMatchObject({ id: lead.id });
    expect(r.body.can.confirm).toBe(false);
  });

  it('refuses extraction on an event without a project', async () => {
    const e = await newEvent({ project: null });
    auth.as(host);
    const r = await send('GET', `/${e.id}/outcomes`);
    expect(r.body.can.extract).toBe(false);
    expect(r.body.can.reasons.extract).toBe('EVENT_NO_PROJECT');
    expect(r.body.assignees).toEqual([]);
  });
});

describe('POST /:id/outcomes/extract', () => {
  it('answers 403 AI_QUOTA_EXCEEDED with resetAt when the daily AI limit is reached', async () => {
    const e = await newEvent();
    const before = await noteOf(e.id);
    const reset = new Date('2026-12-02T00:00:00.000Z');
    ai.mockRejectedValueOnce(new AiQuotaError(reset));
    auth.as(host);
    const r = await send('POST', `/${e.id}/outcomes/extract`, { baseUpdatedAt: before.updatedAt });
    expectApiError(r, 403, 'AI_QUOTA_EXCEEDED');
    expect(r.body.resetAt).toBe(reset.toISOString());
  });

  it('replaces open drafts, keeps confirmed rows and moves the minutes to waiting_confirm', async () => {
    const e = await newEvent();
    await db.insert(eventOutcome).values([
      {
        eventId: e.id,
        kind: 'decision',
        position: 0,
        text: 'Lama, final',
        status: 'confirmed',
        confirmedAt: new Date(),
      },
      { eventId: e.id, kind: 'task', position: 1, text: 'Lama, draf' },
    ]);
    const before = await noteOf(e.id);
    auth.as(host);
    const r = await send('POST', `/${e.id}/outcomes/extract`, { baseUpdatedAt: before.updatedAt });
    expect(r.status).toBe(200);
    expect(r.body.items.map((i: { text: string }) => i.text)).toEqual([
      'Lama, final',
      `Siapkan laporan ${SECRET}`,
      'Rilis hari Jumat',
    ]);
    expect(r.body.items.map((i: { position: number }) => i.position)).toEqual([0, 1, 2]);
    expect(r.body.note).toMatchObject({
      status: 'waiting_confirm',
      revision: before.revision + 1,
      stale: false,
    });
    expect(r.body.note.updatedAt).toBe(before.updatedAt);
    const input = ai.mock.calls[0]?.[0];
    expect(input?.people.find((p) => p.id === other.id)?.present).toBe(true);
    expect(input?.people.find((p) => p.id === lead.id)?.present).toBe(false);
  });

  it('lets a guest run the first sort but not re-run it over open drafts', async () => {
    const e = await newEvent();
    const before = await noteOf(e.id);
    auth.as(other);
    const path = `/${e.id}/outcomes/extract`;
    const first = await send('POST', path, { baseUpdatedAt: before.updatedAt });
    expect(first.status).toBe(200);
    ai.mockClear();
    expectApiError(
      await send('POST', path, { baseUpdatedAt: before.updatedAt }),
      403,
      'NOT_MANAGER',
    );
    expect(ai).not.toHaveBeenCalled();
    auth.as(host);
    expect((await send('POST', path, { baseUpdatedAt: before.updatedAt })).status).toBe(200);
  });

  it('writes no drafts when the event is cancelled during the AI call', async () => {
    const e = await newEvent();
    const before = await noteOf(e.id);
    ai.mockImplementation(async () => {
      await db.update(event).set({ canceledAt: new Date() }).where(eq(event.id, e.id));
      return drafts;
    });
    const r = await send('POST', `/${e.id}/outcomes/extract`, { baseUpdatedAt: before.updatedAt });
    expectApiError(r, 409, 'EVENT_CANCELED');
    expect(await outcomeRows(e.id)).toEqual([]);
  });

  it('moves an empty AI answer to waiting_confirm too', async () => {
    const e = await newEvent();
    ai.mockImplementation(async () => ({ ok: true, items: [] }));
    const before = await noteOf(e.id);
    const r = await send('POST', `/${e.id}/outcomes/extract`, { baseUpdatedAt: before.updatedAt });
    expect(r.status).toBe(200);
    expect(r.body.items).toEqual([]);
    expect(r.body.note.status).toBe('waiting_confirm');
  });

  it('answers NOTE_CONFLICT for an old version and when the minutes change during the call', async () => {
    const e = await newEvent();
    auth.as(host);
    const stale = await send('POST', `/${e.id}/outcomes/extract`, {
      baseUpdatedAt: '2020-01-01T00:00:00.000Z',
    });
    expectApiError(stale, 409, 'NOTE_CONFLICT');
    expect(ai).not.toHaveBeenCalled();

    const before = await noteOf(e.id);
    ai.mockImplementation(async () => {
      await db.update(eventNote).set({ body: 'Teks baru' }).where(eq(eventNote.eventId, e.id));
      return drafts;
    });
    const raced = await send('POST', `/${e.id}/outcomes/extract`, {
      baseUpdatedAt: before.updatedAt,
    });
    expectApiError(raced, 409, 'NOTE_CONFLICT');
    expect(await outcomeRows(e.id)).toEqual([]);
  });

  it('keeps the editor lock: a save with the pre-extraction version still lands', async () => {
    const e = await newEvent();
    const before = await noteOf(e.id);
    await send('POST', `/${e.id}/outcomes/extract`, { baseUpdatedAt: before.updatedAt });
    const put = await call('PUT', `/app/events/${e.id}/note`, {
      body: 'Diperbaiki.',
      baseUpdatedAt: before.updatedAt,
    });
    expect(put.status).toBe(200);
    expect(put.body.note.status).toBe('waiting_confirm');
    expect((await noteOf(e.id)).stale).toBe(true);
  });

  it('maps AI disabled, unavailable, empty minutes and the rate limit', async () => {
    const e = await newEvent();
    const { updatedAt } = await noteOf(e.id);
    const path = `/${e.id}/outcomes/extract`;
    ai.mockImplementation(async () => ({ ok: false, reason: 'disabled' }));
    expectApiError(await send('POST', path, { baseUpdatedAt: updatedAt }), 503, 'AI_DISABLED');
    ai.mockImplementation(async () => ({ ok: false, reason: 'unavailable' }));
    expectApiError(await send('POST', path, { baseUpdatedAt: updatedAt }), 502, 'AI_UNAVAILABLE');

    meetingAiLimiter.reset();
    for (let i = 0; i < MEETING_AI_RATE_MAX; i++) meetingAiLimiter.check(`u:${host.id}`);
    const limited = await send('POST', path, { baseUpdatedAt: updatedAt });
    expectApiError(limited, 429, 'RATE_LIMITED');
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);

    const blank = await events.event({ creator: host, project, note: { body: '   ' } });
    const blankNote = await noteOf(blank.id);
    const empty = await send('POST', `/${blank.id}/outcomes/extract`, {
      baseUpdatedAt: blankNote.updatedAt,
    });
    expectApiError(empty, 400, 'TEXT_EMPTY');
  });

  it('refuses an event without a project with 422 EVENT_NO_PROJECT', async () => {
    const e = await newEvent({ project: null });
    const { updatedAt } = await noteOf(e.id);
    const r = await send('POST', `/${e.id}/outcomes/extract`, { baseUpdatedAt: updatedAt });
    expectApiError(r, 422, 'EVENT_NO_PROJECT');
  });

  it('writes no minutes or outcome text to the log', async () => {
    const spies = (['info', 'warn', 'error'] as const).map((lvl) => spyOn(logger, lvl));
    try {
      const e = await newEvent();
      const { updatedAt } = await noteOf(e.id);
      const r = await send('POST', `/${e.id}/outcomes/extract`, { baseUpdatedAt: updatedAt });
      expect(r.status).toBe(200);
      const logged = spies.flatMap((s) => s.mock.calls).map((c) => JSON.stringify(c));
      expect(logged.length).toBeGreaterThan(0);
      for (const line of logged) expect(line).not.toContain(SECRET);
    } finally {
      for (const s of spies) s.mockRestore();
    }
  });
});

describe('PATCH /:id/outcomes/:outcomeId', () => {
  it('edits an item, bumps the revision, and refuses a non-worker assignee', async () => {
    const e = await newEvent();
    const { ids, revision } = await seedOutcomes(e.id, [{ text: 'Tugas A' }]);
    auth.as(host);
    const path = `/${e.id}/outcomes/${ids[0]}`;
    const ok = await send('PATCH', path, {
      text: '  Tugas  baru ',
      assigneeId: other.id,
      dueDate: '2026-12-01',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.item).toMatchObject({
      text: 'Tugas baru',
      assignee: { id: other.id },
      dueDate: '2026-12-01',
    });
    expect(ok.body.revision).toBe(revision + 1);

    expectApiError(await send('PATCH', path, { assigneeId: watcher.id }), 422, 'VALIDATION');
    expectApiError(await send('PATCH', path, { dueDate: '2026-02-30' }), 422, 'VALIDATION');
    expectApiError(await send('PATCH', path, { text: '   ' }), 422, 'VALIDATION');

    const gone = await send('PATCH', path, { status: 'discarded', assigneeId: null });
    expect(gone.body.item).toMatchObject({ status: 'discarded', assignee: null });
    const back = await send('PATCH', path, { status: 'draft' });
    expect(back.body.item.status).toBe('draft');
  });

  it('refuses a participant who may not confirm', async () => {
    const e = await newEvent();
    const { ids } = await seedOutcomes(e.id, [{ text: 'Tugas A' }]);
    auth.as(other);
    expectApiError(
      await send('PATCH', `/${e.id}/outcomes/${ids[0]}`, { text: 'X' }),
      403,
      'NOT_MANAGER',
    );
  });
});
