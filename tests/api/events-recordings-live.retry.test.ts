/**
 * Live meeting recording after finish: the retry branches of `/transcribe` (rerun the finish job,
 * or only the speaker separation), delete with chunk objects, and the sweep of chunk objects.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { eq } from 'drizzle-orm';
import { Elysia } from 'elysia';
import * as aiResolve from '../../server/ai/ai.resolve';
import * as diarizeMod from '../../server/ai/ai.run.diarize';
import * as transcribeMod from '../../server/ai/ai.run.transcribe';
import { meetingAiLimiter } from '../../server/ai/meeting-photo.service';
import { eventRecordingsApi } from '../../server/api/app-events.recordings';
import { eventRecordingsLiveApi } from '../../server/api/app-events.recordings.live';
import { db } from '../../server/db';
import { eventNoteLiveChunk, eventNoteSource } from '../../server/db/schema';
import { settleRecordings } from '../../server/event/note-recordings.jobs';
import { NOTE_AUDIO_STUCK_MS } from '../../server/event/note-recordings.storage';
import { claimForRead } from '../../server/event/note-sources.repo';
import { sweepNoteSources } from '../../server/event/note-sources.sweep';
import { createEventFactory } from '../event/factory.event';
import { installLiveStorage, webm } from '../event/support.note-live';
import { type Json, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evlr' });
const events = createEventFactory({ tag: 'evlr-t', now: () => new Date() });
const fake = installLiveStorage();
const router = new Elysia({ prefix: '/api/app/events' })
  .use(eventRecordingsApi)
  .use(eventRecordingsLiveApi);
const run = spyOn(transcribeMod, 'transcribeAudio');
const audioOn = spyOn(aiResolve, 'isMeetingAudioAvailable');
const speakersOn = spyOn(diarizeMod, 'isSpeakerSeparationAvailable');
const diarize = spyOn(diarizeMod, 'diarizeAudio');
const TEXT = 'Rapat setuju anggaran.'; // test-only
const SAID = [{ speaker: 1, startMs: 0, endMs: 900, text: 'Selamat pagi.' }]; // test-only
const DAY = 86_400_000;

type Out = { status: number; body: Json };
async function send(method: string, path: string, body?: BodyInit, type?: string): Promise<Out> {
  const headers = type ? { 'content-type': type } : undefined;
  const res = await router.handle(
    new Request(`http://localhost/api/app/events${path}`, { method, body, headers }),
  );
  const text = await res.text();
  return { status: res.status, body: text ? (JSON.parse(text) as Json) : {} };
}
const json = (b: Json) => JSON.stringify(b);
const one = async (eventId: string, sid: string) =>
  (await send('GET', `/${eventId}/note/recordings/${sid}`)).body.source as Json;
const retry = (eventId: string, sid: string) =>
  send('POST', `/${eventId}/note/recordings/${sid}/transcribe`);

/** A live session with piece 0 and part 0 (and an optional unjoined part 1); not finished. */
async function recorded(eventId: string): Promise<string> {
  const r = await send(
    'POST',
    `/${eventId}/note/recordings/live`,
    json({ consent: true, mime: 'audio/webm' }),
    'application/json',
  );
  const sid = (r.body.source as Json).id as string;
  const form = new FormData();
  form.append('file', new Blob([webm(0) as BlobPart]), 'p.webm');
  form.append('startMs', '0');
  await send('PUT', `/${eventId}/note/recordings/${sid}/live/pieces/0`, form);
  await send('PUT', `/${eventId}/note/recordings/${sid}/live/parts/0`, webm(1), 'audio/webm');
  await settleRecordings();
  return sid;
}
const finish = (eventId: string, sid: string) =>
  send(
    'POST',
    `/${eventId}/note/recordings/${sid}/live/finish`,
    json({ pieces: 1, parts: 1, durationSeconds: 30 }),
    'application/json',
  );
const groqFails = () =>
  run.mockImplementation(async () => {
    throw new Error('groq down');
  });

let host: TestUser;
let project: TestProject;

beforeAll(async () => {
  await cleaner.shared(async () => {
    host = await f.user();
    project = await f.project({ lead: host });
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
  run.mockImplementation(async () => ({ text: TEXT, durationSeconds: 30, cfg: {} as never }));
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

const newEvent = () => events.event({ creator: host, project });

describe('retry of a live recording', () => {
  it('is refused while the session is still recording', async () => {
    const e = await newEvent();
    const sid = await recorded(e.id);
    const r = await retry(e.id, sid);
    expect([r.status, r.body.code]).toEqual([409, 'WRONG_STATE']);
  });

  it('a failed live row runs the finish job again and is then done', async () => {
    groqFails();
    const e = await newEvent();
    const sid = await recorded(e.id);
    await finish(e.id, sid);
    await settleRecordings();
    expect(await one(e.id, sid)).toMatchObject({ status: 'failed', rawAvailable: true });
    run.mockImplementation(async () => ({ text: TEXT, durationSeconds: 30, cfg: {} as never }));
    const r = await retry(e.id, sid);
    expect(r.status).toBe(202);
    await settleRecordings();
    expect(await one(e.id, sid)).toMatchObject({
      status: 'done',
      transcript: TEXT,
      playable: true,
    });
    expect(fake.objects.size).toBe(1); // the piece object went once its text was saved
  });

  it('done with failed speakers reruns only the separation', async () => {
    speakersOn.mockImplementation(async () => true);
    diarize.mockImplementation(async () => {
      throw new Error('aai down');
    });
    const e = await newEvent();
    const sid = await recorded(e.id);
    await finish(e.id, sid);
    await settleRecordings();
    expect((await one(e.id, sid)).speakers).toMatchObject({ status: 'failed' });
    diarize.mockImplementation(async () => ({
      utterances: SAID,
      speakerCount: 1,
      durationSeconds: 1,
      language: 'id',
      cfg: {} as never,
    }));
    const r = await retry(e.id, sid);
    expect(r.status).toBe(202);
    await settleRecordings();
    const v = await one(e.id, sid);
    expect(v).toMatchObject({ status: 'done', transcript: TEXT });
    expect(v.speakers).toMatchObject({ status: 'done', count: 1 });
    expect(run).toHaveBeenCalledTimes(1); // no new plain text
    expect(diarize).toHaveBeenCalledTimes(2);
  });
});

/** Makes the finish job wait inside its piece retry until `release()`; `entered` resolves there. */
function blockFinish() {
  let release!: () => void;
  let enter!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const entered = new Promise<void>((r) => (enter = r));
  run.mockImplementation(async () => {
    enter();
    await gate;
    return { text: TEXT, durationSeconds: 30, cfg: {} as never };
  });
  return { release, entered };
}
const rowOf = async (sid: string) =>
  (await db.select().from(eventNoteSource).where(eq(eventNoteSource.id, sid)))[0];
const stale = (sid: string, at = new Date(Date.now() - NOTE_AUDIO_STUCK_MS - 60_000)) =>
  db.update(eventNoteSource).set({ updatedAt: at }).where(eq(eventNoteSource.id, sid));

describe('one finish job per live recording', () => {
  it('a retry while the finish job still runs here is refused; the job still finishes', async () => {
    groqFails(); // the piece stays open, so finish retries it and blocks there
    const e = await newEvent();
    const sid = await recorded(e.id);
    const job = blockFinish();
    expect((await finish(e.id, sid)).status).toBe(202);
    await job.entered;
    const claimed = (await rowOf(sid)).updatedAt;
    await stale(sid); // past the stale window, as for a job that runs very long
    const r = await retry(e.id, sid);
    expect([r.status, r.body.code]).toEqual([409, 'WRONG_STATE']);
    await stale(sid, claimed);
    job.release();
    await settleRecordings();
    expect(await one(e.id, sid)).toMatchObject({
      status: 'done',
      transcript: TEXT,
      playable: true,
    });
  });

  it('a stale finish job cannot overwrite a row another process took over', async () => {
    groqFails();
    const e = await newEvent();
    const sid = await recorded(e.id);
    const job = blockFinish();
    await finish(e.id, sid);
    await job.entered;
    await stale(sid);
    const takeover = await claimForRead(e.id, sid, NOTE_AUDIO_STUCK_MS);
    expect(takeover).toBeInstanceOf(Date);
    job.release();
    await settleRecordings();
    const row = await rowOf(sid);
    expect(row.status).toBe('pending');
    expect(row.updatedAt.getTime()).toBe((takeover as Date).getTime());
    expect([row.storageKey, row.transcript]).toEqual([null, null]);
    expect(fake.objects.size).toBe(1); // only part 0: the stale job's joined file was dropped
  });
});

describe('delete and sweep of live chunks', () => {
  it('deleting a session that is still recording removes its chunk objects and row', async () => {
    groqFails(); // the piece keeps its object
    const e = await newEvent();
    const sid = await recorded(e.id);
    expect(fake.objects.size).toBe(2);
    const r = await send('DELETE', `/${e.id}/note/recordings/${sid}`);
    expect(r.status).toBe(204);
    expect(fake.objects.size).toBe(0);
    expect(await db.select().from(eventNoteSource).where(eq(eventNoteSource.id, sid))).toEqual([]);
  });

  it('a delete whose objects cannot all go leaves the event; the sweep finishes it', async () => {
    groqFails();
    const e = await newEvent();
    const sid = await recorded(e.id);
    fake.failDelete = true;
    expect((await send('DELETE', `/${e.id}/note/recordings/${sid}`)).status).toBe(204);
    expect(fake.objects.size).toBe(2);
    expect(await rowOf(sid)).toMatchObject({ eventId: null });
    const list = await send('GET', `/${e.id}/note/recordings`);
    expect((list.body.items as Json[]).map((i) => i.id)).not.toContain(sid);
    fake.failDelete = false;
    await sweepNoteSources(new Date());
    expect(fake.objects.size).toBe(0);
    expect(await rowOf(sid)).toBeUndefined();
  });

  it('sweeps chunk objects of an expired session and of an orphan', async () => {
    groqFails();
    const e = await newEvent();
    const expired = await recorded(e.id);
    await db
      .update(eventNoteSource)
      .set({ deleteRawAfter: new Date(Date.now() - DAY) })
      .where(eq(eventNoteSource.id, expired));
    const e2 = await newEvent();
    const orphan = await recorded(e2.id);
    await db
      .update(eventNoteSource)
      .set({ eventId: null, deleteRawAfter: new Date(Date.now() + DAY) })
      .where(eq(eventNoteSource.id, orphan));
    expect(fake.objects.size).toBe(4);

    const r = await sweepNoteSources(new Date());
    expect(r.chunksDeleted).toBeGreaterThanOrEqual(4);
    expect(r.orphansRemoved).toBeGreaterThanOrEqual(1);
    expect(fake.objects.size).toBe(0);
    const left = await db
      .select()
      .from(eventNoteLiveChunk)
      .where(eq(eventNoteLiveChunk.sourceId, expired));
    expect(left.every((c) => c.storageKey === null)).toBe(true);
    expect(await db.select().from(eventNoteSource).where(eq(eventNoteSource.id, orphan))).toEqual(
      [],
    );
    await db.delete(eventNoteSource).where(eq(eventNoteSource.id, expired));
  });
});
