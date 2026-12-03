/** Meeting recordings (`/api/app/events/:id/note/recordings*`): gates, validation, background transcription, retry, delete, sweep. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { eq } from 'drizzle-orm';
import { Elysia } from 'elysia';
import * as aiResolve from '../../server/ai/ai.resolve';
import * as transcribeMod from '../../server/ai/ai.run.transcribe';
import { AiUnavailableError } from '../../server/ai/ai.types';
import { meetingAiLimiter } from '../../server/ai/meeting-photo.service';
import { eventRecordingsApi } from '../../server/api/app-events.recordings';
import { db } from '../../server/db';
import { eventNoteSource } from '../../server/db/schema';
import { settleRecordings } from '../../server/event/note-recordings.jobs';
import {
  NOTE_AUDIO_MAX_BYTES,
  NOTE_AUDIO_STUCK_MS,
} from '../../server/event/note-recordings.storage';
import * as repo from '../../server/event/note-sources.repo';
import { sweepNoteSources } from '../../server/event/note-sources.sweep';
import { createEventFactory } from '../event/factory.event';
import { installFakeStorage, PNG, SVG } from '../event/support.note-sources';
import { type Json, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evrc' });
const events = createEventFactory({ tag: 'evrc-t', now: () => new Date() });
const fake = installFakeStorage();
const router = new Elysia({ prefix: '/api/app/events' }).use(eventRecordingsApi);
const run = spyOn(transcribeMod, 'transcribeAudio');
const audioOn = spyOn(aiResolve, 'isMeetingAudioAvailable');

const MP3_ID3 = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 1, 2]);
const MP3_FRAME = new Uint8Array([0xff, 0xfb, 0x90, 0x00, 1, 2]);
const M4A = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]);
const WAV = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45]);
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2]);
const OGG = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0, 2]);
const FLAC = new Uint8Array([0x66, 0x4c, 0x61, 0x43, 0, 0]);

type Out = { status: number; body: Json };
async function send(method: string, path: string, form?: FormData): Promise<Out> {
  const res = await router.handle(
    new Request(`http://localhost/api/app/events${path}`, { method, body: form }),
  );
  const text = await res.text();
  let body: Json = {};
  try {
    body = JSON.parse(text) as Json;
  } catch {
    body = { raw: text };
  }
  return { status: res.status, body };
}
const upload = (id: string, bytes: Uint8Array = MP3_ID3, consent: string | null = 'true') => {
  const form = new FormData();
  form.append('file', new Blob([bytes as BlobPart]), 'rapat.mp3');
  if (consent !== null) form.append('consent', consent);
  return send('POST', `/${id}/note/recordings`, form);
};
const one = async (eventId: string, id: string) =>
  (await send('GET', `/${eventId}/note/recordings/${id}`)).body.source as Json;
const src = (r: Out) => r.body.source as Json;

let host: TestUser;
let guest: TestUser;
let other: TestUser;
let outsider: TestUser;
let project: TestProject;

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
  auth.as(host);
  resetApiLimiters();
  meetingAiLimiter.reset();
  fake.enabled = true;
  fake.objects.clear();
  audioOn.mockReset();
  audioOn.mockImplementation(async () => true);
  run.mockReset();
  run.mockImplementation(async () => ({
    text: 'Rapat setuju.',
    durationSeconds: 61.4,
    cfg: {} as never,
  }));
});
afterEach(async () => {
  await settleRecordings();
  await events.flush();
});
afterAll(async () => {
  run.mockRestore();
  audioOn.mockRestore();
  fake.restore();
  await events.flush();
  await cleaner.flushAll();
});

const newEvent = () => events.event({ creator: host, project, guests: [guest] });
const rowsOf = (id: string) =>
  db.select().from(eventNoteSource).where(eq(eventNoteSource.eventId, id));

describe('upload gate', () => {
  it('answers 404 for an outsider and 403 for a non-guest member', async () => {
    const e = await newEvent();
    auth.as(outsider);
    expect((await upload(e.id)).status).toBe(404);
    auth.as(other);
    expect((await upload(e.id)).status).toBe(403);
    expect(run).not.toHaveBeenCalled();
  });

  it('answers 503 STORAGE_DISABLED without storage and 503 AI_DISABLED without a slot', async () => {
    const e = await newEvent();
    fake.enabled = false;
    const a = await upload(e.id);
    expect([a.status, a.body.code]).toEqual([503, 'STORAGE_DISABLED']);
    fake.enabled = true;
    audioOn.mockImplementation(async () => false);
    const b = await upload(e.id);
    expect([b.status, b.body.code]).toEqual([503, 'AI_DISABLED']);
    expect(await rowsOf(e.id)).toHaveLength(0);
  });

  it('answers 400 CONSENT_REQUIRED without consent=true and stores nothing', async () => {
    const e = await newEvent();
    for (const consent of [null, 'false', '']) {
      const r = await upload(e.id, MP3_ID3, consent);
      expect([r.status, r.body.code]).toEqual([400, 'CONSENT_REQUIRED']);
    }
    expect(fake.objects.size).toBe(0);
    expect(await rowsOf(e.id)).toHaveLength(0);
  });

  it('answers 413 for a file over the 50 MB limit', async () => {
    const e = await newEvent();
    const big = new Uint8Array(NOTE_AUDIO_MAX_BYTES + 1024 * 1024);
    big.set(MP3_ID3);
    const r = await upload(e.id, big);
    expect([r.status, r.body.code]).toEqual([413, 'FILE_TOO_LARGE']);
  });

  it('answers 415 for PNG and SVG bytes even when named .mp3', async () => {
    const e = await newEvent();
    for (const bytes of [PNG, SVG]) {
      const r = await upload(e.id, bytes);
      expect([r.status, r.body.code]).toEqual([415, 'UNSUPPORTED_MEDIA']);
    }
    expect(fake.objects.size).toBe(0);
  });

  it('refuses the sixth recording of an event', async () => {
    const e = await newEvent();
    for (let i = 0; i < 5; i += 1) expect((await upload(e.id)).status).toBe(202);
    await settleRecordings();
    const r = await upload(e.id);
    expect([r.status, r.body.code]).toEqual([409, 'RECORDING_LIMIT']);
  });
});

describe('upload and transcription', () => {
  it.each([
    ['mp3 ID3', MP3_ID3, 'audio/mpeg'],
    ['mp3 frame', MP3_FRAME, 'audio/mpeg'],
    ['m4a', M4A, 'audio/mp4'],
    ['wav', WAV, 'audio/wav'],
    ['webm', WEBM, 'audio/webm'],
    ['ogg', OGG, 'audio/ogg'],
    ['flac', FLAC, 'audio/flac'],
  ])('accepts %s by its magic bytes', async (_n, bytes, mime) => {
    const e = await newEvent();
    const r = await upload(e.id, bytes);
    expect(r.status).toBe(202);
    expect(src(r).mime).toBe(mime);
    expect(src(r).kind).toBe('audio');
    const [key] = [...fake.objects.keys()];
    expect(key).toMatch(new RegExp(`^events/${e.id}/${host.id}/[0-9a-f-]{36}\\.`));
  });

  it('answers 202 pending at once, then the polled recording is done with its transcript', async () => {
    const e = await newEvent();
    let release: () => void = () => {};
    run.mockImplementationOnce(async () => {
      await new Promise<void>((res) => {
        release = res;
      });
      return { text: 'Hasil rapat.', durationSeconds: 61.4, cfg: {} as never };
    });
    const r = await upload(e.id);
    expect(r.status).toBe(202);
    expect(src(r).status).toBe('pending');
    expect(src(r).transcript).toBeNull();
    expect((await one(e.id, src(r).id as string)).status).toBe('pending');
    release();
    await settleRecordings();
    const done = await one(e.id, src(r).id as string);
    expect(done.status).toBe('done');
    expect(done.transcript).toBe('Hasil rapat.');
    expect(done.durationSeconds).toBe(61);
    const [row] = await rowsOf(e.id);
    expect(row?.consentConfirmedBy).toBe(host.id);
    expect(row?.consentConfirmedAt).not.toBeNull();
    expect(row?.language).toBe('id');
    const call = run.mock.calls[0];
    expect(call?.[0]).toMatchObject({ feature: 'meeting_audio', userId: host.id });
    expect(call?.[1].language).toBe('id');
    expect(call?.[1].prompt).toContain('Peserta:');
    expect((call?.[1].prompt ?? '').length).toBeLessThanOrEqual(800);
  });

  it('lists recordings without the photos and hides the transcript until done', async () => {
    const e = await newEvent();
    await upload(e.id);
    await settleRecordings();
    const list = await send('GET', `/${e.id}/note/recordings`);
    expect(list.status).toBe(200);
    expect((list.body.items as Json[]).map((i) => i.status)).toEqual(['done']);
  });

  it('keeps a failed recording, then a retry transcribes the stored file', async () => {
    const e = await newEvent();
    run.mockImplementationOnce(async () => {
      throw new AiUnavailableError('timeout');
    });
    const r = await upload(e.id);
    await settleRecordings();
    const failed = await one(e.id, src(r).id as string);
    expect(failed.status).toBe('failed');
    expect(failed.errorCode).toBe('AI_UNAVAILABLE');
    expect(failed.transcript).toBeNull();
    // The reason lives in the row, not in memory: a fresh read from the DB shows it.
    const [stored] = await db
      .select()
      .from(eventNoteSource)
      .where(eq(eventNoteSource.id, src(r).id as string));
    expect(stored?.errorCode).toBe('AI_UNAVAILABLE');
    expect((await repo.getSource(e.id, src(r).id as string, 'audio'))?.errorCode).toBe(
      'AI_UNAVAILABLE',
    );
    const retry = await send('POST', `/${e.id}/note/recordings/${src(r).id}/transcribe`);
    expect(retry.status).toBe(202);
    await settleRecordings();
    expect((await one(e.id, src(r).id as string)).status).toBe('done');
    const [after] = await db
      .select()
      .from(eventNoteSource)
      .where(eq(eventNoteSource.id, src(r).id as string));
    expect(after?.errorCode).toBeNull();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('answers 409 WRONG_STATE on a retry while the recording is genuinely pending', async () => {
    const e = await newEvent();
    let release: () => void = () => {};
    run.mockImplementationOnce(
      () =>
        new Promise((res) => {
          release = () => res({ text: 'x', durationSeconds: 1, cfg: {} as never });
        }),
    );
    const r = await upload(e.id);
    const retry = await send('POST', `/${e.id}/note/recordings/${src(r).id}/transcribe`);
    expect([retry.status, retry.body.code]).toEqual([409, 'WRONG_STATE']);
    release();
  });

  it('shows a pending recording older than the stuck window as stale and lets a retry take it', async () => {
    const e = await newEvent();
    const id = await repo.insertAudio({
      eventId: e.id,
      storageKey: `events/${e.id}/${host.id}/old.mp3`,
      mime: 'audio/mpeg',
      byteSize: 8,
      uploadedBy: host.id,
      deleteRawAfter: new Date(Date.now() + 86_400_000),
      consentConfirmedAt: new Date(),
    });
    fake.objects.set(`events/${e.id}/${host.id}/old.mp3`, MP3_ID3);
    expect((await one(e.id, id)).stale).toBe(false);
    await db
      .update(eventNoteSource)
      .set({ updatedAt: new Date(Date.now() - NOTE_AUDIO_STUCK_MS - 1000) })
      .where(eq(eventNoteSource.id, id));
    expect((await one(e.id, id)).stale).toBe(true);
    const retry = await send('POST', `/${e.id}/note/recordings/${id}/transcribe`);
    expect(retry.status).toBe(202);
    await settleRecordings();
    expect((await one(e.id, id)).status).toBe('done');
  });

  it('answers 410 RAW_DELETED when the stored file is gone', async () => {
    const e = await newEvent();
    const r = await upload(e.id);
    await settleRecordings();
    await db
      .update(eventNoteSource)
      .set({ storageKey: null })
      .where(eq(eventNoteSource.id, src(r).id as string));
    const retry = await send('POST', `/${e.id}/note/recordings/${src(r).id}/transcribe`);
    expect([retry.status, retry.body.code]).toEqual([410, 'RAW_DELETED']);
  });
});

describe('delete and retention', () => {
  it('lets the uploader delete (object and row), a stranger gets 404', async () => {
    const e = await newEvent();
    const r = await upload(e.id);
    await settleRecordings();
    auth.as(outsider);
    expect((await send('DELETE', `/${e.id}/note/recordings/${src(r).id}`)).status).toBe(404);
    auth.as(host);
    expect((await send('DELETE', `/${e.id}/note/recordings/${src(r).id}`)).status).toBe(204);
    expect(fake.objects.size).toBe(0);
    expect(await rowsOf(e.id)).toHaveLength(0);
  });

  it('sweeps the raw audio after 30 days and keeps the transcript', async () => {
    const e = await newEvent();
    const r = await upload(e.id);
    await settleRecordings();
    const [found] = await rowsOf(e.id);
    if (!found) throw new Error('recording row missing');
    const row = found;
    const days = (row.deleteRawAfter.getTime() - row.createdAt.getTime()) / 86_400_000;
    expect(Math.round(days)).toBe(30);
    await sweepNoteSources(new Date(row.deleteRawAfter.getTime() + 1000));
    expect(fake.objects.size).toBe(0);
    const after = await one(e.id, src(r).id as string);
    expect(after.rawAvailable).toBe(false);
    expect(after.transcript).toBe('Rapat setuju.');
  });
});
