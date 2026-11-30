/**
 * Minutes status once meeting outcomes exist (Putaran 1): `waiting_confirm` survives text edits,
 * "Tandai final" is refused on a project event, and a server-side status change keeps the version
 * an open editor holds, so it never causes a false 409.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import type { Principal } from '../../server/access/types';
import { db } from '../../server/db';
import { eventNote } from '../../server/db/schema';
import {
  CONFIRM_VIA_OUTCOMES,
  resolveSaveStatus,
  setNoteStatusKeepingVersion,
} from '../../server/event/events.note-status';
import { type SaveNoteResult, saveNote } from '../../server/event/events.notes';
import { toPrincipal } from '../../server/project/membership.query';
import { createCleaner } from '../support/cleanup';
import { ATLAS_NOW } from '../support/clock';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';
import { createEventFactory, type EventInput } from './factory.event';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'enstat' });
const perTest = createEventFactory({ tag: 'enstat-t', now: () => ATLAS_NOW });

afterEach(() => perTest.flush());
afterAll(async () => {
  await perTest.flush();
  await cleaner.flushAll();
});

const principal = (u: TestUser): Principal => toPrincipal({ user: u, role: u.role });

let lead: TestUser;
let host: TestUser;
let project: TestProject;

beforeAll(async () => {
  await cleaner.shared(async () => {
    lead = await f.user({ role: 'project_manager' });
    host = await f.user();
    project = await f.project({ lead, members: [[host, 'member']] });
  });
});

const meeting = (over: Partial<EventInput> = {}) =>
  perTest.event({ creator: host, project, ...over });

function ok(res: SaveNoteResult) {
  if (!res.ok) throw new Error(`save refused with ${res.code}`);
  return res;
}

const statusOf = async (eventId: string) =>
  (await db.select().from(eventNote).where(eq(eventNote.eventId, eventId)))[0];

describe('resolveSaveStatus', () => {
  it('defaults to draft and keeps waiting_confirm for a draft or empty request', () => {
    expect(resolveSaveStatus(undefined, undefined, true)).toEqual({ ok: true, status: 'draft' });
    expect(resolveSaveStatus(undefined, 'waiting_confirm', true)).toEqual({
      ok: true,
      status: 'waiting_confirm',
    });
    expect(resolveSaveStatus('draft', 'waiting_confirm', true)).toEqual({
      ok: true,
      status: 'waiting_confirm',
    });
  });

  it('refuses confirmed on a project event and allows it on a personal one', () => {
    expect(resolveSaveStatus('confirmed', 'draft', true)).toEqual({
      ok: false,
      code: 'WRONG_STATE',
      error: CONFIRM_VIA_OUTCOMES,
    });
    expect(resolveSaveStatus('confirmed', 'waiting_confirm', false)).toEqual({
      ok: true,
      status: 'confirmed',
    });
  });
});

describe('saveNote with meeting outcomes', () => {
  it('keeps waiting_confirm when the text is edited, with or without status draft', async () => {
    const e = await meeting();
    const first = ok(await saveNote(principal(host), { eventId: e.id, body: 'Draf.' }));
    await setNoteStatusKeepingVersion(e.id, { status: 'waiting_confirm' });

    const plain = ok(
      await saveNote(principal(host), {
        eventId: e.id,
        body: 'Draf, diperbaiki.',
        baseUpdatedAt: first.note.updatedAt,
      }),
    );
    expect(plain.note.status).toBe('waiting_confirm');
    expect(plain.badge).toBe('waiting_confirm');

    const asDraft = ok(
      await saveNote(principal(host), {
        eventId: e.id,
        body: 'Draf, diperbaiki lagi.',
        status: 'draft',
        baseUpdatedAt: plain.note.updatedAt,
      }),
    );
    expect(asDraft.note.status).toBe('waiting_confirm');
  });

  it('refuses "Tandai final" on a project event with the outcomes hint', async () => {
    const e = await meeting();
    const first = ok(await saveNote(principal(host), { eventId: e.id, body: 'Hasil.' }));
    const res = await saveNote(principal(host), {
      eventId: e.id,
      body: 'Hasil.',
      status: 'confirmed',
      baseUpdatedAt: first.note.updatedAt,
    });
    expect(res).toMatchObject({ ok: false, code: 'WRONG_STATE', error: CONFIRM_VIA_OUTCOMES });
    expect((await statusOf(e.id))?.status).toBe('draft');
  });

  it('refuses a first save that asks for confirmed on a project event', async () => {
    const e = await meeting();
    const res = await saveNote(principal(lead), {
      eventId: e.id,
      body: 'Langsung final.',
      status: 'confirmed',
    });
    expect(res).toMatchObject({ ok: false, code: 'WRONG_STATE', latest: null });
    expect(await statusOf(e.id)).toBeUndefined();
  });

  it('lets an open editor save after a server-side status change (no false 409)', async () => {
    const e = await meeting();
    const opened = ok(await saveNote(principal(host), { eventId: e.id, body: 'Versi satu.' }));
    const before = await statusOf(e.id);

    expect(await setNoteStatusKeepingVersion(e.id, { status: 'waiting_confirm' })).toBe(true);
    const after = await statusOf(e.id);
    expect(after?.status).toBe('waiting_confirm');
    expect(after?.updatedAt.getTime()).toBe(before?.updatedAt.getTime() as number);

    const saved = ok(
      await saveNote(principal(host), {
        eventId: e.id,
        body: 'Versi dua.',
        baseUpdatedAt: opened.note.updatedAt,
      }),
    );
    expect(saved.note.body).toBe('Versi dua.');
    expect(saved.note.status).toBe('waiting_confirm');
  });

  it('reports false when the event has no minutes to change', async () => {
    const e = await meeting();
    expect(await setNoteStatusKeepingVersion(e.id, { status: 'waiting_confirm' })).toBe(false);
  });
});
