/**
 * Live meeting recording (`/api/app/events/:id/note/recordings/live*`): start and resume, pieces
 * and parts (idempotent per seq), finish with missing chunks and gaps, the joined text and file.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { and, eq } from 'drizzle-orm';
import { Elysia } from 'elysia';
import * as aiResolve from '../../server/ai/ai.resolve';
import * as diarizeMod from '../../server/ai/ai.run.diarize';
import * as transcribeMod from '../../server/ai/ai.run.transcribe';
import { meetingAiLimiter } from '../../server/ai/meeting-photo.service';
import { eventRecordingsApi } from '../../server/api/app-events.recordings';
import { eventRecordingsLiveApi } from '../../server/api/app-events.recordings.live';
import { db } from '../../server/db';
import { eventNoteLiveChunk, eventNoteSource } from '../../server/db/schema';
import {
  LIVE_MAX_DURATION_MS,
  LIVE_PART_MAX_BYTES,
  LIVE_PIECE_MAX_BYTES,
} from '../../server/event/note-live.dto';
import { settleRecordings } from '../../server/event/note-recordings.jobs';
import { NOTE_AUDIO_MAX_PER_EVENT } from '../../server/event/note-recordings.storage';
import * as repo from '../../server/event/note-sources.repo';
import { logger } from '../../server/logger';
import { createEventFactory } from '../event/factory.event';
import { concat, installLiveStorage, webm } from '../event/support.note-live';
import { PNG } from '../event/support.note-sources';
import { type Json, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evlv' });
const events = createEventFactory({ tag: 'evlv-t', now: () => new Date() });
const fake = installLiveStorage();
const router = new Elysia({ prefix: '/api/app/events' })
  .use(eventRecordingsApi)
  .use(eventRecordingsLiveApi);
const run = spyOn(transcribeMod, 'transcribeAudio');
const audioOn = spyOn(aiResolve, 'isMeetingAudioAvailable');
const speakersOn = spyOn(diarizeMod, 'isSpeakerSeparationAvailable');
const diarize = spyOn(diarizeMod, 'diarizeAudio');

// test-only: piece n (WebM bytes ending in n) is heard as TEXTS[n]; pieces 0/1 overlap by 3 words.
const TEXTS = ['Selamat pagi, kita bahas anggaran', 'kita bahas anggaran tahun depan.', 'Setuju.'];
const textOf = async (audio: Blob) => {
  const b = new Uint8Array(await audio.arrayBuffer());
  return TEXTS[b[b.length - 1] ?? 0] ?? '';
};

type Out = { status: number; body: Json };
async function send(method: string, path: string, body?: BodyInit, type?: string): Promise<Out> {
  const headers = type ? { 'content-type': type } : undefined;
  const res = await router.handle(
    new Request(`http://localhost/api/app/events${path}`, { method, body, headers }),
  );
  const text = await res.text();
  return { status: res.status, body: text ? (JSON.parse(text) as Json) : {} };
}
const start = (eventId: string, body: Json = { consent: true, mime: 'audio/webm;codecs=opus' }) =>
  send('POST', `/${eventId}/note/recordings/live`, JSON.stringify(body), 'application/json');
function piece(
  eventId: string,
  sid: string,
  seq: number,
  bytes = webm(seq),
  startMs = seq * 30_000,
) {
  const form = new FormData();
  form.append('file', new Blob([bytes as BlobPart]), 'p.webm');
  form.append('startMs', String(startMs));
  return send('PUT', `/${eventId}/note/recordings/${sid}/live/pieces/${seq}`, form);
}
const part = (eventId: string, sid: string, seq: number, bytes: Uint8Array) =>
  send(
    'PUT',
    `/${eventId}/note/recordings/${sid}/live/parts/${seq}`,
    bytes as BodyInit,
    'audio/webm',
  );
const finish = (eventId: string, sid: string, body: Json) =>
  send(
    'POST',
    `/${eventId}/note/recordings/${sid}/live/finish`,
    JSON.stringify(body),
    'application/json',
  );
const one = async (eventId: string, sid: string) =>
  (await send('GET', `/${eventId}/note/recordings/${sid}`)).body.source as Json;
const chunksOf = (sid: string, kind: 'piece' | 'part') =>
  db
    .select()
    .from(eventNoteLiveChunk)
    .where(and(eq(eventNoteLiveChunk.sourceId, sid), eq(eventNoteLiveChunk.kind, kind)));
const sidOf = (r: Out) => (r.body.source as Json).id as string;

let host: TestUser;
let guest: TestUser;
let project: TestProject;

beforeAll(async () => {
  await cleaner.shared(async () => {
    host = await f.user();
    guest = await f.user();
    project = await f.project({ lead: host, members: [[guest, 'member']] });
  });
});
beforeEach(() => {
  auth.as(host);
  resetApiLimiters();
  meetingAiLimiter.reset();
  fake.enabled = true;
  fake.failDelete = false;
  fake.objects.clear();
  audioOn.mockReset();
  audioOn.mockImplementation(async () => true);
  speakersOn.mockReset();
  speakersOn.mockImplementation(async () => false);
  diarize.mockReset();
  run.mockReset();
  run.mockImplementation(async (_ctx, req) => ({
    text: await textOf(req.audio),
    durationSeconds: 30,
    cfg: {} as never,
  }));
});
afterEach(async () => {
  await settleRecordings();
  await events.flush();
});
afterAll(async () => {
  for (const s of [run, audioOn, speakersOn, diarize]) s.mockRestore();
  fake.restore();
  await events.flush();
  await cleaner.flushAll();
});

const newEvent = () => events.event({ creator: host, project, guests: [guest] });

describe('POST /live', () => {
  it('starts a recording row (201) and resumes the open one of the same user (200)', async () => {
    const e = await newEvent();
    const r = await start(e.id);
    expect(r.status).toBe(201);
    expect(r.body.source).toMatchObject({ status: 'recording', origin: 'live', playable: false });
    expect((r.body.source as Json).mime).toBe('audio/webm');
    const again = await start(e.id);
    expect([again.status, sidOf(again)]).toEqual([200, sidOf(r)]);
    // Another participant gets a session of their own.
    auth.as(guest);
    const theirs = await start(e.id);
    expect(theirs.status).toBe(201);
    expect(sidOf(theirs)).not.toBe(sidOf(r));
  });

  it('answers the gates of the contract', async () => {
    const e = await newEvent();
    expect((await start(e.id, { consent: false, mime: 'audio/webm' })).body.code).toBe(
      'CONSENT_REQUIRED',
    );
    const bad = await start(e.id, { consent: true, mime: 'video/quicktime' });
    expect([bad.status, bad.body.code]).toEqual([415, 'UNSUPPORTED_TYPE']);
    audioOn.mockImplementation(async () => false);
    const off = await start(e.id);
    expect([off.status, off.body.code]).toEqual([409, 'AI_DISABLED']);
    fake.enabled = false;
    const noStorage = await start(e.id);
    expect([noStorage.status, noStorage.body.code]).toEqual([503, 'STORAGE_DISABLED']);
  });

  it('refuses a sixth recording of the event with 409 LIMIT_REACHED', async () => {
    const e = await newEvent();
    for (let i = 0; i < NOTE_AUDIO_MAX_PER_EVENT; i++) {
      await repo.insertAudio({
        eventId: e.id,
        storageKey: `events/${e.id}/x/${i}.mp3`,
        mime: 'audio/mpeg',
        byteSize: 1,
        uploadedBy: host.id,
        deleteRawAfter: new Date(Date.now() + 86_400_000),
        consentConfirmedAt: new Date(),
      });
    }
    const r = await start(e.id);
    expect([r.status, r.body.code]).toEqual([409, 'LIMIT_REACHED']);
  });
});

describe('pieces and parts', () => {
  it('stores a piece (202), answers a resend with 200 and transcribes it once', async () => {
    const e = await newEvent();
    const sid = sidOf(await start(e.id));
    const first = await piece(e.id, sid, 0);
    expect([first.status, first.body.seq]).toEqual([202, 0]);
    const again = await piece(e.id, sid, 0);
    expect([again.status, again.body.seq]).toEqual([200, 0]);
    await settleRecordings();
    expect(run).toHaveBeenCalledTimes(1);
    const [row] = await chunksOf(sid, 'piece');
    expect(row).toMatchObject({ status: 'done', transcript: TEXTS[0], storageKey: null });
    expect(fake.objects.size).toBe(0); // the piece object is deleted once its text is saved
  });

  it('refuses bad pieces: type, size, start beyond 3 h, someone else’s row', async () => {
    const e = await newEvent();
    const sid = sidOf(await start(e.id));
    expect((await piece(e.id, sid, 0, PNG)).status).toBe(415);
    const big = new Uint8Array(LIVE_PIECE_MAX_BYTES + 1);
    big.set(webm(0));
    expect((await piece(e.id, sid, 0, big)).status).toBe(413);
    const late = await piece(e.id, sid, 0, webm(0), LIVE_MAX_DURATION_MS + 1);
    expect([late.status, late.body.code]).toEqual([409, 'LIVE_TOO_LONG']);
    auth.as(guest);
    expect((await piece(e.id, sid, 0)).status).toBe(404);
    expect((await part(e.id, sid, 0, webm(1))).status).toBe(404);
    expect(await chunksOf(sid, 'piece')).toHaveLength(0);
  });

  it('stores parts (204, resend too); only part 0 is type-checked; 2 MB each', async () => {
    const e = await newEvent();
    const sid = sidOf(await start(e.id));
    expect((await part(e.id, sid, 0, PNG)).status).toBe(415);
    expect((await part(e.id, sid, 0, webm(1))).status).toBe(204);
    expect((await part(e.id, sid, 0, webm(1))).status).toBe(204);
    expect((await part(e.id, sid, 1, new Uint8Array([7, 7]))).status).toBe(204);
    const big = await part(e.id, sid, 2, new Uint8Array(LIVE_PART_MAX_BYTES + 1));
    expect([big.status, big.body.code]).toEqual([413, 'FILE_TOO_LARGE']);
    expect(await chunksOf(sid, 'part')).toHaveLength(2);
  });
});

describe('last activity of an open session', () => {
  const backdate = (sid: string, at: Date) =>
    db.update(eventNoteSource).set({ updatedAt: at }).where(eq(eventNoteSource.id, sid));
  const lastChunkAt = async (eventId: string, sid: string) =>
    Date.parse(((await one(eventId, sid)).live as Json).lastChunkAt as string);

  it('a new chunk moves live.lastChunkAt, a resend does not, a finished row has none', async () => {
    const e = await newEvent();
    const sid = sidOf(await start(e.id));
    const old = new Date(Date.now() - 60 * 60_000);
    await backdate(sid, old);
    expect(await lastChunkAt(e.id, sid)).toBe(old.getTime());
    await part(e.id, sid, 0, webm(1));
    const moved = await lastChunkAt(e.id, sid);
    expect(moved).toBeGreaterThan(old.getTime());
    await backdate(sid, old);
    expect((await part(e.id, sid, 0, webm(1))).status).toBe(204);
    expect(await lastChunkAt(e.id, sid)).toBe(old.getTime());
    expect((await piece(e.id, sid, 0, webm(0), 0)).status).toBe(202);
    expect(await lastChunkAt(e.id, sid)).toBeGreaterThan(old.getTime());
    await finish(e.id, sid, { pieces: 1, parts: 1, durationSeconds: 30 });
    expect((await one(e.id, sid)).live).toBeNull();
  });
});

describe('POST /:sid/live/finish', () => {
  it('lists missing chunks with 409 CHUNKS_MISSING and keeps recording', async () => {
    const e = await newEvent();
    const sid = sidOf(await start(e.id));
    await piece(e.id, sid, 1);
    await part(e.id, sid, 0, webm(1));
    const r = await finish(e.id, sid, { pieces: 3, parts: 2, durationSeconds: 90 });
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({
      code: 'CHUNKS_MISSING',
      missing: { pieces: [0, 2], parts: [1] },
    });
    expect((await one(e.id, sid)).status).toBe('recording');
  });

  it('joins texts in seq order with the overlap trimmed and the parts into one file', async () => {
    const info = spyOn(logger, 'info');
    const e = await newEvent();
    const sid = sidOf(await start(e.id));
    // Out of order on purpose: seq decides, not arrival.
    for (const s of [2, 0, 1]) expect((await piece(e.id, sid, s)).status).toBe(202);
    const parts = [webm(10, 11), new Uint8Array([12, 13, 14]), new Uint8Array([15])];
    for (const [i, b] of parts.entries()) await part(e.id, sid, i, b);
    const r = await finish(e.id, sid, { pieces: 3, parts: 3, durationSeconds: 95.4 });
    expect(r.status).toBe(202);
    expect((r.body.source as Json).status).toBe('pending');
    await settleRecordings();
    const v = await one(e.id, sid);
    expect(v).toMatchObject({
      status: 'done',
      durationSeconds: 95,
      playable: true,
      speakers: null,
    });
    expect(v.transcript).toBe('Selamat pagi, kita bahas anggaran tahun depan. Setuju.');
    const [row] = await db.select().from(eventNoteSource).where(eq(eventNoteSource.id, sid));
    const joined = fake.objects.get(row?.storageKey ?? '');
    expect(joined).toEqual(concat(...parts));
    expect([row?.byteSize, row?.mime]).toEqual([10, 'audio/webm']);
    expect(fake.objects.size).toBe(1); // pieces and parts deleted, only the joined file left
    expect((await chunksOf(sid, 'part')).every((c) => c.storageKey === null)).toBe(true);
    const logged = JSON.stringify(info.mock.calls);
    info.mockRestore();
    expect(logged).not.toContain('anggaran');
    expect(logged).not.toContain(row?.storageKey ?? '-');
    // Stopped: more chunks are refused, a repeated finish answers the row as it is.
    expect((await piece(e.id, sid, 3)).body.code).toBe('NOT_RECORDING');
    expect((await finish(e.id, sid, { pieces: 3, parts: 3, durationSeconds: 95 })).status).toBe(
      202,
    );
  });

  it('with acceptGaps joins only the unbroken run of parts from 0', async () => {
    const e = await newEvent();
    const sid = sidOf(await start(e.id));
    await piece(e.id, sid, 0);
    await part(e.id, sid, 0, webm(1));
    await part(e.id, sid, 1, new Uint8Array([2]));
    await part(e.id, sid, 3, new Uint8Array([4]));
    const r = await finish(e.id, sid, {
      pieces: 2,
      parts: 4,
      durationSeconds: 60,
      acceptGaps: true,
    });
    expect(r.status).toBe(202);
    await settleRecordings();
    const [row] = await db.select().from(eventNoteSource).where(eq(eventNoteSource.id, sid));
    expect(fake.objects.get(row?.storageKey ?? '')).toEqual(concat(webm(1), new Uint8Array([2])));
    expect(row?.transcript).toBe(TEXTS[0]);
    expect(fake.objects.size).toBe(1); // part 3 (after the gap) is deleted too
  });

  it('refuses a duration beyond 3 h', async () => {
    const e = await newEvent();
    const sid = sidOf(await start(e.id));
    const r = await finish(e.id, sid, {
      pieces: 0,
      parts: 0,
      durationSeconds: LIVE_MAX_DURATION_MS / 1000 + 3600,
    });
    expect([r.status, r.body.code]).toEqual([400, 'LIVE_TOO_LONG']);
  });
});

describe('finish with speaker separation', () => {
  const said = [
    { speaker: 1, startMs: 0, endMs: 900, text: 'Selamat pagi.' },
    { speaker: 2, startMs: 1000, endMs: 2000, text: 'Kita mulai.' },
  ];

  it('every piece failed but separation worked: the transcript comes from the speakers', async () => {
    speakersOn.mockImplementation(async () => true);
    diarize.mockImplementation(async () => ({
      utterances: said,
      speakerCount: 2,
      durationSeconds: 2,
      language: 'id',
      cfg: {} as never,
    }));
    run.mockImplementation(async () => {
      throw new Error('groq down');
    });
    const e = await newEvent();
    const sid = sidOf(await start(e.id));
    await piece(e.id, sid, 0);
    await part(e.id, sid, 0, webm(1, 2));
    await finish(e.id, sid, { pieces: 1, parts: 1, durationSeconds: 30 });
    await settleRecordings();
    expect(run).toHaveBeenCalledTimes(2); // the failed piece was retried once at finish
    const v = await one(e.id, sid);
    expect(v).toMatchObject({ status: 'done', transcript: 'Selamat pagi. Kita mulai.' });
    expect(v.speakers).toMatchObject({ status: 'done', count: 2 });
    const sent = diarize.mock.calls[0]?.[1].audio as Blob;
    expect(new Uint8Array(await sent.arrayBuffer())).toEqual(webm(1, 2));
  });

  it('both failed: the row is failed and the joined file is kept for a retry', async () => {
    speakersOn.mockImplementation(async () => true);
    diarize.mockImplementation(async () => {
      throw new Error('aai down');
    });
    run.mockImplementation(async () => {
      throw new Error('groq down');
    });
    const e = await newEvent();
    const sid = sidOf(await start(e.id));
    await piece(e.id, sid, 0);
    await part(e.id, sid, 0, webm(1));
    await finish(e.id, sid, { pieces: 1, parts: 1, durationSeconds: 30 });
    await settleRecordings();
    const v = await one(e.id, sid);
    expect(v).toMatchObject({
      status: 'failed',
      errorCode: 'TRANSCRIBE_FAILED',
      rawAvailable: true,
    });
    expect(v.playable).toBe(true);
  });
});
