/**
 * Loader of the minutes print page (`/app/events/:id/minutes/print`): the same access as the notes
 * page (hidden event = 404, guest outside the project sees the task count only), blocked with 409
 * until the outcomes are confirmed (or, without a project, until the minutes are marked final), and
 * the transcript/photo appendices only when asked for.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import { loader } from '../../app/routes/print/event-minutes';
import { db } from '../../server/db';
import { eventNoteSource, task } from '../../server/db/schema';
import { saveNote } from '../../server/event/events.notes';
import { toPrincipal } from '../../server/project/membership.query';
import { seedOutcomes, send } from '../api/events-outcomes.harness';
import { resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';
import { createEventFactory } from './factory.event';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'mnpr' });
const events = createEventFactory({ tag: 'mnpr-t', now: () => new Date() });

let host: TestUser;
let stranger: TestUser;
let outsider: TestUser;
let doer: TestUser;
let pending: TestUser;
let project: TestProject;
const sourceIds: string[] = [];

beforeAll(async () => {
  await cleaner.shared(async () => {
    const lead = await f.user({ role: 'project_manager' });
    host = await f.user();
    stranger = await f.user();
    outsider = await f.user();
    doer = await f.user({ name: `Pelaksana ${crypto.randomUUID().slice(0, 8)}` }); // test-only
    pending = await f.user({ status: 'pending' });
    project = await f.project({
      lead,
      members: [
        [host, 'member'],
        [doer, 'member'],
      ],
    });
  });
});
beforeEach(() => {
  auth.as(null);
  resetApiLimiters();
});
afterEach(async () => {
  // Sources outlive their event (SET NULL for the storage sweeper), so they are removed here.
  if (sourceIds.length)
    await db.delete(eventNoteSource).where(inArray(eventNoteSource.id, sourceIds));
  sourceIds.length = 0;
  await events.flush();
  await cleaner.flushTest();
});
afterAll(async () => {
  await events.flush();
  await cleaner.flushAll();
});

type Loaded = Awaited<ReturnType<typeof loader>>;

type Refused = { status: number; message?: unknown; location?: string | null };

/** Runs the loader as `who` (null = signed out); a thrown `data()` or redirect comes back as `Refused`. */
async function load(who: TestUser | null, id: string, query = ''): Promise<Loaded | Refused> {
  auth.as(who);
  const request = new Request(`http://x/app/events/${id}/minutes/print${query}`);
  try {
    return await loader({ request, params: { id }, context: {} } as Parameters<typeof loader>[0]);
  } catch (e) {
    if (e instanceof Response) return { status: e.status, location: e.headers.get('Location') };
    const thrown = e as { init?: { status?: number }; data?: unknown };
    return { status: thrown.init?.status ?? 0, message: thrown.data };
  }
}

const loaded = (r: Awaited<ReturnType<typeof load>>): Loaded => {
  if ('status' in r) throw new Error(`expected the minutes, got ${r.status}`);
  return r;
};

// `stranger` is a guest of the meeting but not a member of its project.
const newEvent = () =>
  events.event({ creator: host, project, guests: [stranger], note: { body: 'Catatan rapat.' } });

/** Seeds two tasks and a decision, confirms them as the host; tracks the created tasks. */
async function confirmed() {
  const e = await newEvent();
  const { revision } = await seedOutcomes(e.id, [
    { text: 'Siapkan anggaran', assigneeId: doer.id },
    { text: 'Kirim undangan' },
    { text: 'Rilis ditunda ke Januari', kind: 'decision' },
    { text: 'Dibuang', kind: 'question', status: 'discarded' },
  ]);
  auth.as(host);
  expect((await send('POST', `/${e.id}/outcomes/confirm`, { revision })).status).toBe(200);
  const made = await db.select({ id: task.id }).from(task).where(eq(task.projectId, project.id));
  for (const row of made) cleaner.track('task', row.id);
  return e;
}

const APPENDICES = '?transcript=1&photos=1';

/** A separated recording, a read photo and a failed photo; returns their ids in that order. */
async function seedSources(eventId: string): Promise<string[]> {
  const base = { eventId, byteSize: 10, uploadedBy: host.id, deleteRawAfter: new Date() };
  const photo = { ...base, kind: 'photo' as const, mime: 'image/png' };
  const rows = await db
    .insert(eventNoteSource)
    .values([
      {
        ...base,
        kind: 'audio',
        mime: 'audio/webm',
        status: 'done',
        transcript: 'teks polos',
        speakersStatus: 'done',
        speakerCount: 2,
        speakerNames: { '2': 'Budi' },
        utterances: [
          { speaker: 1, startMs: 0, endMs: 900, text: 'Selamat pagi.' },
          { speaker: 2, startMs: 1000, endMs: 1900, text: 'Siap.' },
        ],
        consentConfirmedAt: new Date(),
      },
      { ...photo, status: 'done', storageKey: `test/${eventId}-a.png` }, // test-only
      { ...photo, status: 'failed', storageKey: `test/${eventId}-b.png` }, // test-only
    ])
    .returning({ id: eventNoteSource.id });
  const ids = rows.map((r) => r.id);
  sourceIds.push(...ids);
  return ids;
}

const imageOf = (eventId: string, id: string | undefined) =>
  `/api/app/events/${eventId}/note/photos/${id}/image`;

describe('minutes print loader: guard', () => {
  it('sends a signed-out visitor to the login page', async () => {
    const e = await confirmed();
    const r = (await load(null, e.id)) as Refused;
    expect(r.status).toBe(302);
    expect(r.location).toStartWith('/login');
  });

  it('sends a pending account to the waiting page', async () => {
    const e = await confirmed();
    expect(await load(pending, e.id)).toMatchObject({ status: 302, location: '/waiting' });
  });
});

describe('minutes print loader: access', () => {
  it('answers 404 to someone who may not see the event', async () => {
    const e = await confirmed();
    expect(await load(outsider, e.id)).toMatchObject({ status: 404 });
  });

  it('answers 409 while the outcomes are not confirmed yet', async () => {
    const e = await newEvent();
    await seedOutcomes(e.id, [{ text: 'Belum dikonfirmasi' }]);
    const r = await load(host, e.id);
    expect(r).toMatchObject({ status: 409 });
    expect(String((r as { message: unknown }).message)).toContain('dikonfirmasi');
  });

  it('gives a guest from outside the project the task count, not the task names', async () => {
    const e = await confirmed();
    const { view } = loaded(await load(stranger, e.id));
    expect(view.tasks).toEqual([]);
    expect(view.hiddenTaskCount).toBe(2);
    expect(view.decisions).toEqual(['Rilis ditunda ke Januari']);
  });

  it('answers 404 to an outsider even with the appendices asked for', async () => {
    const e = await confirmed();
    await seedSources(e.id);
    expect(await load(outsider, e.id, APPENDICES)).toMatchObject({ status: 404 });
  });

  it('with appendices, a guest outside the project still gets the count, not titles or assignees', async () => {
    const e = await confirmed();
    const ids = await seedSources(e.id);
    const { view } = loaded(await load(stranger, e.id, APPENDICES));
    expect(view.tasks).toEqual([]);
    expect(view.hiddenTaskCount).toBe(2);
    const printed = JSON.stringify(view);
    for (const hidden of ['Siapkan anggaran', 'Kirim undangan', doer.name]) {
      expect(printed).not.toContain(hidden);
    }
    // Same as the notes page: a guest may read the meeting's recordings and photos.
    expect(view.transcripts?.map((t) => t.text)).toEqual([
      'Pembicara 1: Selamat pagi.\nBudi: Siap.',
    ]);
    expect(view.photos?.map((p) => p.imageUrl)).toEqual([imageOf(e.id, ids[1])]);
  });
});

describe('minutes print loader: content', () => {
  it('lists confirmed outcomes, the created tasks and who reviewed them', async () => {
    const e = await confirmed();
    const { view } = loaded(await load(host, e.id));
    expect(view.body).toBe('Catatan rapat.');
    expect(view.tasks.map((t) => [t.title, t.status])).toEqual([
      ['Siapkan anggaran', 'todo'],
      ['Kirim undangan', 'todo'],
    ]);
    expect(view.hiddenTaskCount).toBe(0);
    expect(view.questions).toEqual([]);
    expect(view.review.by).toBe(host.name);
    expect(view.review.at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(view.transcripts).toBeNull();
    expect(view.photos).toBeNull();
  });

  it('adds the labelled transcript and read photos only when asked for', async () => {
    const e = await confirmed();
    const ids = await seedSources(e.id);

    const plain = loaded(await load(host, e.id)).view;
    expect(plain.transcripts).toBeNull();
    expect(plain.photos).toBeNull();

    const full = loaded(await load(host, e.id, APPENDICES)).view;
    expect(full.transcripts?.map((t) => t.text)).toEqual([
      'Pembicara 1: Selamat pagi.\nBudi: Siap.',
    ]);
    // The failed photo (ids[2]) is left out: only photos with status `done` are printed.
    expect(full.photos?.map((p) => p.imageUrl)).toEqual([imageOf(e.id, ids[1])]);
  });

  it('shows the assignee of a follow-up task to a project member', async () => {
    const e = await confirmed();
    const { view } = loaded(await load(host, e.id));
    expect(view.tasks[0]?.assignee).toBe(doer.name);
  });
});

describe('minutes print loader: event without a project', () => {
  const personal = (status: 'draft' | 'confirmed' = 'draft') =>
    events.event({ creator: host, guests: [stranger], note: { body: 'Catatan pribadi.', status } });

  /** Writes the minutes and marks them final in one real save, as "Tandai final" does. */
  async function markedFinal() {
    const e = await events.event({ creator: host, guests: [stranger] });
    // An outcome left over in the table must still not reach the document.
    await seedOutcomes(e.id, [{ text: 'Tidak dicetak', kind: 'decision' }]);
    const p = toPrincipal({ user: host, role: host.role });
    const r = await saveNote(p, { eventId: e.id, body: 'Catatan final.', status: 'confirmed' });
    if (!r.ok) throw new Error(`saveNote refused: ${r.code}`);
    return e;
  }

  it('answers 409 naming "Tandai final" while the minutes are a draft', async () => {
    const e = await personal();
    const r = await load(host, e.id);
    expect(r).toMatchObject({ status: 409 });
    expect(String((r as { message: unknown }).message)).toContain('ditandai final');
  });

  it('prints final minutes without outcome sections, reviewed by whoever marked them final', async () => {
    const e = await markedFinal();
    const { view } = loaded(await load(host, e.id));
    expect(view.withOutcomes).toBe(false);
    expect(view.body).toBe('Catatan final.');
    expect([view.decisions, view.information, view.questions, view.tasks]).toEqual([
      [],
      [],
      [],
      [],
    ]);
    expect(view.hiddenTaskCount).toBe(0);
    expect(view.review.by).toBe(host.name);
    expect(JSON.stringify(view)).not.toContain('Tidak dicetak');
  });

  it('keeps the access rules: a guest reads it, an outsider gets 404', async () => {
    const e = await markedFinal();
    expect(loaded(await load(stranger, e.id)).view.body).toBe('Catatan final.');
    expect(await load(outsider, e.id)).toMatchObject({ status: 404 });
  });

  it('records no reviewer when nobody is stored as marking the minutes final', async () => {
    const e = await personal('confirmed');
    expect(loaded(await load(host, e.id)).view.review).toEqual({ by: null, at: null });
  });
});

describe('minutes print loader: project event rule', () => {
  it('names the outcomes, not "Tandai final", while a project event is unconfirmed', async () => {
    const e = await newEvent();
    const r = await load(host, e.id);
    expect(r).toMatchObject({ status: 409 });
    expect(String((r as { message: unknown }).message)).toContain('hasil rapat dikonfirmasi');
  });

  it('prints the outcome sections once confirmed', async () => {
    const e = await confirmed();
    expect(loaded(await load(host, e.id)).view.withOutcomes).toBe(true);
  });
});
