/** Meeting photos (`/api/app/events/:id/note/photos*`): policy order, validation, retry, proxy, delete. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { eq } from 'drizzle-orm';
import { Elysia } from 'elysia';
import type { TranscribeResult } from '../../server/ai/meeting-photo.service';
import * as photoAi from '../../server/ai/meeting-photo.service';
import { meetingAiLimiter } from '../../server/ai/meeting-photo.service';
import { eventPhotosApi } from '../../server/api/app-events.photos';
import { storageFilesApi } from '../../server/api/storage-files';
import { db } from '../../server/db';
import { eventNote, eventNoteSource } from '../../server/db/schema';
import {
  NOTE_PHOTO_MAX_BYTES,
  NOTE_PHOTO_STUCK_MS,
} from '../../server/event/note-sources.storage';
import { createEventFactory } from '../event/factory.event';
import {
  aiState,
  GIF,
  HEIC,
  installFakeStorage,
  JPG,
  PNG,
  SVG,
} from '../event/support.note-sources';
import { type Json, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evph' });
const events = createEventFactory({ tag: 'evph-t', now: () => new Date() });
const fake = installFakeStorage();
const router = new Elysia({ prefix: '/api/app/events' }).use(eventPhotosApi);
const files = new Elysia({ prefix: '/api' }).use(storageFilesApi);

type Out = { status: number; body: Json; headers: Headers };
/** A JSON object body as `Json`; anything else (an image, an empty 204) as `{ raw }`. */
function toBody(text: string): Json {
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { raw: text };
  }
  return typeof parsed === 'object' && parsed !== null ? (parsed as Json) : { raw: text };
}
async function send(method: string, path: string, form?: FormData): Promise<Out> {
  const res = await router.handle(
    new Request(`http://localhost/api/app/events${path}`, { method, body: form }),
  );
  return { status: res.status, body: toBody(await res.text()), headers: res.headers };
}
const upload = (id: string, bytes: Uint8Array = PNG, name = 'foto.png') => {
  const form = new FormData();
  form.append('file', new Blob([bytes as BlobPart]), name);
  return send('POST', `/${id}/note/photos`, form);
};

let host: TestUser;
let guest: TestUser;
let other: TestUser;
let outsider: TestUser;
let project: TestProject;
const read = spyOn(photoAi, 'transcribePhoto');

beforeAll(async () => {
  await cleaner.shared(async () => {
    host = await f.user();
    guest = await f.user();
    other = await f.user();
    outsider = await f.user();
    project = await f.project({
      lead: host,
      members: [
        [guest, 'member'],
        [other, 'member'],
      ],
    });
  });
});
beforeEach(() => {
  auth.as(null);
  resetApiLimiters();
  meetingAiLimiter.reset();
  fake.enabled = true;
  fake.objects.clear();
  aiState.enabled = true;
  read.mockReset();
  read.mockImplementation(
    async (): Promise<TranscribeResult> => ({
      ok: true,
      text: 'Rapat setuju.',
      legibility: 'full',
    }),
  );
});
afterEach(() => events.flush());
afterAll(async () => {
  read.mockRestore();
  fake.restore();
  await events.flush();
  await cleaner.flushAll();
});

const newEvent = (extra: Partial<Parameters<typeof events.event>[0]> = {}) =>
  events.event({ creator: host, project, guests: [guest], ...extra });
const rowsOf = (id: string) =>
  db.select().from(eventNoteSource).where(eq(eventNoteSource.eventId, id));

describe('upload gate', () => {
  it('answers 401 without a session', async () => {
    const e = await newEvent();
    expect((await upload(e.id)).status).toBe(401);
  });

  it('answers 403 for a project member who is not a guest', async () => {
    const e = await newEvent();
    auth.as(other);
    const r = await upload(e.id);
    expect(r.status).toBe(403);
    expect(r.body.code).toBe('NOT_MEMBER');
  });

  it('answers 404 for an event the caller cannot see', async () => {
    const e = await newEvent();
    auth.as(outsider);
    expect((await upload(e.id)).status).toBe(404);
  });

  it('answers 503 STORAGE_DISABLED without storage', async () => {
    const e = await newEvent();
    auth.as(host);
    fake.enabled = false;
    const r = await upload(e.id);
    expect(r.status).toBe(503);
    expect(r.body.code).toBe('STORAGE_DISABLED');
  });

  it('answers 503 AI_DISABLED and stores nothing', async () => {
    const e = await newEvent();
    auth.as(host);
    aiState.enabled = false;
    const r = await upload(e.id);
    expect(r.status).toBe(503);
    expect(r.body.code).toBe('AI_DISABLED');
    expect(fake.objects.size).toBe(0);
    expect(await rowsOf(e.id)).toHaveLength(0);
  });

  it('answers 429 once the AI limit is spent', async () => {
    const e = await newEvent();
    auth.as(host);
    let last = await upload(e.id);
    for (let i = 0; i < 6 && last.status !== 429; i++) last = await upload(e.id);
    expect(last.status).toBe(429);
    expect(last.body.code).toBe('RATE_LIMITED');
    expect(last.headers.get('retry-after')).toBeTruthy();
  });

  it('refuses a canceled event', async () => {
    const e = await newEvent({ canceledAt: new Date(), canceledBy: host, cancelReason: 'x' });
    auth.as(host);
    const r = await upload(e.id);
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('EVENT_CANCELED');
    expect(fake.objects.size).toBe(0);
  });

  it('refuses photos once the minutes are final', async () => {
    const e = await newEvent({ project: null, note: { body: 'Hasil.', status: 'confirmed' } });
    auth.as(host);
    const r = await upload(e.id);
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('WRONG_STATE');
    expect(await db.select().from(eventNote).where(eq(eventNote.eventId, e.id))).toHaveLength(1);
  });
});

describe('upload validation', () => {
  it('answers 400 FILE_REQUIRED without a file', async () => {
    const e = await newEvent();
    auth.as(host);
    const r = await send('POST', `/${e.id}/note/photos`, new FormData());
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('FILE_REQUIRED');
  });

  it('answers 413 above the size limit', async () => {
    const e = await newEvent();
    auth.as(host);
    const big = new Uint8Array(NOTE_PHOTO_MAX_BYTES + 1);
    big.set(PNG);
    const r = await upload(e.id, big);
    expect(r.status).toBe(413);
    expect(r.body.code).toBe('FILE_TOO_LARGE');
  });

  it.each([
    ['SVG', SVG],
    ['GIF', GIF],
    ['HEIC', HEIC],
    ['garbage under a .jpg name', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])],
  ])('answers 415 for %s', async (_n, bytes) => {
    const e = await newEvent();
    auth.as(host);
    const r = await upload(e.id, bytes, 'foto.jpg');
    expect(r.status).toBe(415);
    expect(r.body.code).toBe('UNSUPPORTED_TYPE');
    expect(fake.objects.size).toBe(0);
  });

  it('refuses a bad file before spending the AI limit', async () => {
    const e = await newEvent();
    auth.as(host);
    for (let i = 0; i < 8; i++) expect((await upload(e.id, SVG, 'x.jpg')).status).toBe(415);
    expect((await upload(e.id)).status).toBe(201);
  });

  it('answers 409 PHOTO_LIMIT at ten photos', async () => {
    const e = await newEvent();
    auth.as(host);
    for (let i = 0; i < 10; i++) {
      await db.insert(eventNoteSource).values({
        eventId: e.id,
        kind: 'photo',
        mime: 'image/png',
        byteSize: 1,
        deleteRawAfter: new Date(Date.now() + 86_400_000),
      });
    }
    const r = await upload(e.id);
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('PHOTO_LIMIT');
  });
});

describe('upload and read', () => {
  it('stores under events/<event>/<user>/, reads the text and answers 201', async () => {
    const e = await newEvent();
    auth.as(guest);
    const r = await upload(e.id, JPG, 'rahasia.jpg');
    expect(r.status).toBe(201);
    expect(r.body.text).toBe('Rapat setuju.');
    expect(r.body.source.status).toBe('done');
    const [key] = [...fake.objects.keys()];
    expect(key).toMatch(new RegExp(`^events/${e.id}/${guest.id}/[\\w-]+\\.jpg$`));
    expect(key).not.toContain('rahasia');
    const [row] = await rowsOf(e.id);
    expect(row?.storageKey).toBe(key as string);
    expect(row?.transcript).toBe('Rapat setuju.');
    // retention ~30 days
    const days = ((row?.deleteRawAfter.getTime() ?? 0) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29.9);
  });

  it('keeps a failed photo, then the retry endpoint reads it', async () => {
    const e = await newEvent();
    auth.as(host);
    read.mockImplementationOnce(async () => ({ ok: false, reason: 'unavailable' }));
    const r = await upload(e.id);
    expect(r.status).toBe(502);
    expect(r.body.source.status).toBe('failed');
    expect(fake.objects.size).toBe(1);
    const again = await send('POST', `/${e.id}/note/photos/${r.body.source.id}/transcribe`);
    expect(again.status).toBe(200);
    expect(again.body.text).toBe('Rapat setuju.');
    expect(again.body.source.status).toBe('done');
  });

  it('answers 422 PHOTO_UNREADABLE and keeps the photo', async () => {
    const e = await newEvent();
    auth.as(host);
    read.mockImplementationOnce(async () => ({ ok: false, reason: 'unreadable' }));
    const r = await upload(e.id);
    expect(r.status).toBe(422);
    expect(r.body.code).toBe('PHOTO_UNREADABLE');
    expect((await rowsOf(e.id))[0]?.status).toBe('failed');
  });

  it('refuses a retry while a read runs, and takes over one stuck past the threshold', async () => {
    const e = await newEvent();
    auth.as(host);
    const id = (await upload(e.id)).body.source.id as string;
    const path = `/${e.id}/note/photos/${id}/transcribe`;
    const setRow = (updatedAt: Date) =>
      db
        .update(eventNoteSource)
        .set({ status: 'pending', updatedAt })
        .where(eq(eventNoteSource.id, id));
    await setRow(new Date());
    const busy = await send('POST', path);
    expect([busy.status, busy.body.code]).toEqual([409, 'WRONG_STATE']);
    await setRow(new Date(Date.now() - NOTE_PHOTO_STUCK_MS - 1000));
    const again = await send('POST', path);
    expect([again.status, again.body.source.status]).toEqual([200, 'done']);
  });

  it('lets only one of two racing retries call the AI', async () => {
    const e = await newEvent();
    auth.as(host);
    read.mockImplementationOnce(async () => ({ ok: false, reason: 'unavailable' }));
    const id = (await upload(e.id)).body.source.id as string;
    read.mockClear();
    // A slow read keeps the winner's claim held while the other retry tries to take it.
    read.mockImplementation(async () => {
      await Bun.sleep(50);
      return { ok: true, text: 'Rapat setuju.', legibility: 'full' };
    });
    const path = `/${e.id}/note/photos/${id}/transcribe`;
    const both = await Promise.all([send('POST', path), send('POST', path)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('answers 410 RAW_DELETED when retrying a swept photo', async () => {
    const e = await newEvent();
    auth.as(host);
    const r = await upload(e.id);
    await db
      .update(eventNoteSource)
      .set({ storageKey: null })
      .where(eq(eventNoteSource.id, r.body.source.id));
    const again = await send('POST', `/${e.id}/note/photos/${r.body.source.id}/transcribe`);
    expect(again.status).toBe(410);
    expect(again.body.code).toBe('RAW_DELETED');
  });

  it('lists newest first without the storage key and proxies the image', async () => {
    const e = await newEvent();
    auth.as(host);
    await upload(e.id);
    const second = await upload(e.id, JPG);
    const list = await send('GET', `/${e.id}/note/photos`);
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(2);
    expect(list.body.items[0].id).toBe(second.body.source.id);
    expect(JSON.stringify(list.body)).not.toContain('storageKey');
    for (const key of fake.objects.keys()) expect(JSON.stringify(list.body)).not.toContain(key);
    expect(list.body.items[0].uploadedBy.id).toBe(host.id);
    const img = await send('GET', `/${e.id}/note/photos/${second.body.source.id}/image`);
    expect(img.status).toBe(200);
    expect(img.headers.get('content-type')).toBe('image/jpeg');
    expect(img.headers.get('cache-control')).toBe('private, max-age=300');
    expect(img.headers.get('x-content-type-options')).toBe('nosniff');
    expect(img.headers.get('content-disposition')).toBe('inline');
  });

  it('hides the list and the image from an outsider and across events with 404', async () => {
    const e = await newEvent();
    const e2 = await newEvent();
    auth.as(host);
    const id = (await upload(e.id)).body.source.id as string;
    expect((await send('GET', `/${e2.id}/note/photos/${id}/image`)).status).toBe(404);
    auth.as(outsider);
    expect((await send('GET', `/${e.id}/note/photos`)).status).toBe(404);
    expect((await send('GET', `/${e.id}/note/photos/${id}/image`)).status).toBe(404);
  });

  it('does not serve events/ objects through the public storage route', async () => {
    const e = await newEvent();
    auth.as(host);
    await upload(e.id);
    const [key] = [...fake.objects.keys()];
    const res = await files.handle(new Request(`http://localhost/api/storage/${key}`));
    expect(res.status).toBe(404);
  });
});

describe('delete', () => {
  it('lets the uploader delete, removing object and row', async () => {
    const e = await newEvent();
    auth.as(guest);
    const r = await upload(e.id);
    const del = await send('DELETE', `/${e.id}/note/photos/${r.body.source.id}`);
    expect(del.status).toBe(204);
    expect(fake.objects.size).toBe(0);
    expect(await rowsOf(e.id)).toHaveLength(0);
  });

  it('refuses another plain member and 404s a source of another event', async () => {
    const e = await newEvent();
    const e2 = await newEvent();
    auth.as(guest);
    const r = await upload(e.id);
    auth.as(other);
    const del = await send('DELETE', `/${e.id}/note/photos/${r.body.source.id}`);
    expect(del.status).toBe(403);
    auth.as(host);
    const cross = await send('DELETE', `/${e2.id}/note/photos/${r.body.source.id}`);
    expect(cross.status).toBe(404);
    const mgr = await send('DELETE', `/${e.id}/note/photos/${r.body.source.id}`);
    expect(mgr.status).toBe(204);
  });
});
