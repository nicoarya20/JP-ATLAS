/**
 * Loader of the minutes print page (`/app/events/:id/minutes/print`): the same access as the notes
 * page (hidden event = 404, guest outside the project sees the task count only), blocked with 409
 * until the outcomes are confirmed, and the transcript/photo appendices only when asked for.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import { loader } from '../../app/routes/print/event-minutes';
import { db } from '../../server/db';
import { eventNoteSource, task } from '../../server/db/schema';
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
let project: TestProject;
const sourceIds: string[] = [];

beforeAll(async () => {
  await cleaner.shared(async () => {
    const lead = await f.user({ role: 'project_manager' });
    host = await f.user();
    stranger = await f.user();
    outsider = await f.user();
    project = await f.project({ lead, members: [[host, 'member']] });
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

/** Runs the loader as `who`; a thrown `data()` comes back as `{ status, message }`. */
async function load(
  who: TestUser,
  id: string,
  query = '',
): Promise<Loaded | { status: number; message: unknown }> {
  auth.as(who);
  const request = new Request(`http://x/app/events/${id}/minutes/print${query}`);
  try {
    return await loader({ request, params: { id }, context: {} } as Parameters<typeof loader>[0]);
  } catch (e) {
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
    { text: 'Siapkan anggaran' },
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

  it('adds the labelled transcript and the stored photos only when asked for', async () => {
    const e = await confirmed();
    const base = { eventId: e.id, mime: 'audio/webm', byteSize: 10, uploadedBy: host.id };
    const rows = await db
      .insert(eventNoteSource)
      .values([
        {
          ...base,
          kind: 'audio',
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
          deleteRawAfter: new Date(),
        },
        {
          ...base,
          kind: 'photo',
          mime: 'image/png',
          status: 'done',
          storageKey: `test/${e.id}.png`, // test-only
          deleteRawAfter: new Date(),
        },
      ])
      .returning({ id: eventNoteSource.id });
    sourceIds.push(...rows.map((r) => r.id));

    const plain = loaded(await load(host, e.id)).view;
    expect(plain.transcripts).toBeNull();
    expect(plain.photos).toBeNull();

    const full = loaded(await load(host, e.id, '?transcript=1&photos=1')).view;
    expect(full.transcripts?.map((t) => t.text)).toEqual([
      'Pembicara 1: Selamat pagi.\nBudi: Siap.',
    ]);
    expect(full.photos?.map((p) => p.imageUrl)).toEqual([
      `/api/app/events/${e.id}/note/photos/${rows[1]?.id}/image`,
    ]);
  });
});
