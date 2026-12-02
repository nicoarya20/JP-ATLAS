/** Recording playback with HTTP Range and speaker renaming (`.../recordings/:sourceId/audio|speakers`). */
import { afterAll, beforeAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { Elysia } from 'elysia';
import { eventRecordingsApi } from '../../server/api/app-events.recordings';
import { audioKey } from '../../server/event/note-recordings.storage';
import * as repo from '../../server/event/note-sources.repo';
import { claimSpeakers, setSpeakersDone } from '../../server/event/note-speakers.repo';
import * as storageMod from '../../server/storage';
import { createEventFactory } from '../event/factory.event';
import { type Json, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evrm' });
const events = createEventFactory({ tag: 'evrm-t', now: () => new Date() });
const router = new Elysia({ prefix: '/api/app/events' }).use(eventRecordingsApi);

// 100 distinct bytes so a slice proves which part was served.
const AUDIO = Uint8Array.from({ length: 100 }, (_, i) => i);
const objects = new Map<string, Uint8Array>();
/** Storage whose files can `.slice(a, b).stream()`, like `Bun.S3File`; a whole-file `stream()` is also there. */
const fakeFile = (key: string) => ({
  exists: async () => objects.has(key),
  stream: () => new Response(objects.get(key) as BodyInit).body,
  slice: (a: number, b: number) => ({
    stream: () => new Response((objects.get(key) as Uint8Array).slice(a, b) as BodyInit).body,
  }),
});
const spies = [
  spyOn(storageMod, 'storageEnabled').mockImplementation(() => true),
  spyOn(storageMod, 'storage').mockImplementation(
    () => ({ file: fakeFile }) as unknown as Bun.S3Client,
  ),
];

let host: TestUser;
let guest: TestUser;
let member: TestUser;
let outsider: TestUser;
let project: TestProject;

beforeAll(async () => {
  await cleaner.shared(async () => {
    host = await f.user();
    guest = await f.user();
    member = await f.user();
    outsider = await f.user();
    project = await f.project({
      lead: host,
      members: [
        [guest, 'member'],
        [member, 'member'],
      ],
    });
  });
});
beforeEach(() => {
  auth.as(host);
  resetApiLimiters();
  objects.clear();
});
afterAll(async () => {
  for (const s of spies) s.mockRestore();
  await events.flush();
  await cleaner.flushAll();
});

type Seed = { speakers?: 'done' | 'pending' | null; count?: number; stored?: boolean };
/** An event with one done recording uploaded by `guest`; the object is stored unless `stored` is false. */
async function seed(o: Seed = {}) {
  const e = await events.event({ creator: host, project, guests: [guest] });
  const key = audioKey(e.id, guest.id, 'mp3');
  const id = await repo.insertAudio({
    eventId: e.id,
    storageKey: key,
    mime: 'audio/mpeg',
    byteSize: AUDIO.byteLength,
    uploadedBy: guest.id,
    deleteRawAfter: new Date(Date.now() + 86_400_000),
    consentConfirmedAt: new Date(),
  });
  if (o.stored !== false) objects.set(key, AUDIO);
  const speakers = o.speakers === undefined ? 'done' : o.speakers;
  await repo.setAudioDone(id, { transcript: 'Halo.', durationSeconds: 5, language: 'id' });
  if (speakers) {
    const startedAt = await claimSpeakers(e.id, id, 60_000);
    if (!startedAt) throw new Error('claim failed');
    if (speakers === 'done') {
      const count = o.count ?? 2;
      const utterances = Array.from({ length: count }, (_, i) => ({
        speaker: i + 1,
        startMs: i * 1000,
        endMs: i * 1000 + 900,
        text: 'x',
      }));
      await setSpeakersDone(id, startedAt, { utterances, speakerCount: count });
    }
  }
  return { eventId: e.id, id };
}

const audio = (s: { eventId: string; id: string }, range?: string) =>
  router.handle(
    new Request(`http://localhost/api/app/events/${s.eventId}/note/recordings/${s.id}/audio`, {
      headers: range ? { range } : {},
    }),
  );
const rename = async (s: { eventId: string; id: string }, names: unknown) => {
  const res = await router.handle(
    new Request(`http://localhost/api/app/events/${s.eventId}/note/recordings/${s.id}/speakers`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ names }),
    }),
  );
  return { status: res.status, body: (await res.json()) as Json };
};
const bytesOf = async (res: Response) => new Uint8Array(await res.arrayBuffer());

describe('GET audio', () => {
  it('answers 200 with the whole file and Content-Length when no Range is sent', async () => {
    const res = await audio(await seed());
    expect(res.status).toBe(200);
    expect(res.headers.get('content-length')).toBe('100');
    expect(res.headers.get('content-type')).toBe('audio/mpeg');
    expect(res.headers.get('content-range')).toBeNull();
    expect(await bytesOf(res)).toEqual(AUDIO);
  });

  it('answers 206 for bytes=a-b with the right bytes and headers', async () => {
    const res = await audio(await seed(), 'bytes=10-19');
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 10-19/100');
    expect(res.headers.get('content-length')).toBe('10');
    expect(res.headers.get('accept-ranges')).toBe('bytes');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(res.headers.get('content-type')).toBe('audio/mpeg');
    expect(await bytesOf(res)).toEqual(AUDIO.slice(10, 20));
  });

  it('serves a- (to the end) and -n (the last n bytes)', async () => {
    const s = await seed();
    const open = await audio(s, 'bytes=90-');
    expect(open.headers.get('content-range')).toBe('bytes 90-99/100');
    expect(await bytesOf(open)).toEqual(AUDIO.slice(90));
    const tail = await audio(s, 'bytes=-5');
    expect(tail.status).toBe(206);
    expect(tail.headers.get('content-range')).toBe('bytes 95-99/100');
    expect(await bytesOf(tail)).toEqual(AUDIO.slice(95));
  });

  it('answers 416 with Content-Range bytes */size when a is beyond the file', async () => {
    const res = await audio(await seed(), 'bytes=100-');
    expect(res.status).toBe(416);
    expect(res.headers.get('content-range')).toBe('bytes */100');
    expect(((await res.json()) as Json).code).toBe('RANGE_NOT_SATISFIABLE');
  });

  it('answers 416 for multiple ranges', async () => {
    const res = await audio(await seed(), 'bytes=0-5,10-15');
    expect(res.status).toBe(416);
    expect(res.headers.get('content-range')).toBe('bytes */100');
  });

  it('answers 404 when the row has no object, no stored key or the speaker source is missing', async () => {
    expect((await audio(await seed({ stored: false }))).status).toBe(404);
    const s = await seed();
    expect((await audio({ eventId: s.eventId, id: 'nope' })).status).toBe(404);
  });

  it('lets an event guest listen, and hides the event from an outsider', async () => {
    const s = await seed();
    auth.as(guest);
    expect((await audio(s)).status).toBe(200);
    auth.as(outsider);
    expect((await audio(s)).status).toBe(404);
  });
});

describe('PUT speakers', () => {
  it('trims names, merges them and shows them on the view', async () => {
    const s = await seed({ count: 3 });
    const r = await rename(s, { '1': '  Budi  ', '3': 'Sari' });
    expect(r.status).toBe(200);
    const sp = (r.body.source as Json).speakers as Json;
    expect(sp.names).toEqual({ '1': 'Budi', '3': 'Sari' });
    const again = await rename(s, { '2': 'Ani' });
    expect(((again.body.source as Json).speakers as Json).names).toEqual({
      '1': 'Budi',
      '2': 'Ani',
      '3': 'Sari',
    });
  });

  it('removes a name given as an empty or blank string', async () => {
    const s = await seed();
    await rename(s, { '1': 'Budi', '2': 'Ani' });
    const r = await rename(s, { '1': '   ', '2': '' });
    expect(((r.body.source as Json).speakers as Json).names).toEqual({});
  });

  it('accepts 60 characters and refuses 61', async () => {
    const s = await seed();
    expect((await rename(s, { '1': 'a'.repeat(60) })).status).toBe(200);
    const r = await rename(s, { '1': 'a'.repeat(61) });
    expect([r.status, r.body.code]).toEqual([400, 'VALIDATION']);
  });

  it('refuses keys outside 1..speaker_count and non-numeric keys with 400', async () => {
    const s = await seed({ count: 2 });
    for (const k of ['0', '3', 'x', '1.5', '-1']) {
      const r = await rename(s, { [k]: 'Budi' });
      expect([r.status, r.body.code]).toEqual([400, 'VALIDATION']);
    }
  });

  it('answers 409 until the speakers are separated', async () => {
    for (const speakers of [null, 'pending'] as const) {
      const r = await rename(await seed({ speakers }), { '1': 'Budi' });
      expect([r.status, r.body.code]).toEqual([409, 'WRONG_STATE']);
    }
  });

  it('lets the uploader and the Lead rename, refuses another member and hides from an outsider', async () => {
    const s = await seed();
    auth.as(guest);
    expect((await rename(s, { '1': 'Budi' })).status).toBe(200);
    auth.as(host);
    expect((await rename(s, { '2': 'Ani' })).status).toBe(200);
    auth.as(member);
    expect((await rename(s, { '1': 'X' })).status).toBe(403);
    auth.as(outsider);
    expect((await rename(s, { '1': 'X' })).status).toBe(404);
  });
});

describe('GET speakers', () => {
  const speakersOf = async (s: { eventId: string; id: string }) => {
    const res = await router.handle(
      new Request(`http://localhost/api/app/events/${s.eventId}/note/recordings/${s.id}/speakers`),
    );
    return { status: res.status, body: (await res.json()) as Json };
  };

  it('gives any viewer of the event the utterances and names, 409 before separation', async () => {
    const s = await seed({ count: 3 });
    auth.as(member);
    const r = await speakersOf(s);
    expect(r.status).toBe(200);
    expect(r.body.speakers).toMatchObject({ count: 3, names: {} });
    expect((r.body.speakers as Json).utterances).toHaveLength(3);
    auth.as(host);
    for (const speakers of [null, 'pending'] as const) {
      const pending = await speakersOf(await seed({ speakers }));
      expect([pending.status, pending.body.code]).toEqual([409, 'WRONG_STATE']);
    }
  });

  it('hides the recording from an outsider', async () => {
    const s = await seed();
    auth.as(outsider);
    expect((await speakersOf(s)).status).toBe(404);
  });
});
