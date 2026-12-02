/**
 * Live meeting recording around the edges: last activity of an open session, one open session
 * per person and event, a chunk row that cannot be written, and the finish job with speaker separation (no piece text, stale retry).
 */
import { describe, expect, it, spyOn } from 'bun:test';
import { eq } from 'drizzle-orm';
import { db } from '../../server/db';
import { eventNoteSource } from '../../server/db/schema';
import * as liveRepo from '../../server/event/note-live.repo';
import { settleRecordings } from '../../server/event/note-recordings.jobs';
import { NOTE_SPEAKERS_STUCK_MS, speakersWaitMs } from '../../server/event/note-speakers.format';
import { webm } from '../event/support.note-live';
import type { Json } from '../support/api';
import { liveHarness, TEXTS } from './support.recordings-live';

const h = liveHarness('evle');
const { fake, run, speakersOn, diarize, newEvent, start, piece, part, finish, retry } = h;
const { one, rowOf, sidOf, chunksOf } = h;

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

describe('one open session per person and event', () => {
  it('two parallel starts open one row: one 201, one 200 with the same id', async () => {
    const e = await newEvent();
    const both = await Promise.all([start(e.id), start(e.id)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(sidOf(both[0])).toBe(sidOf(both[1]));
  });

  it('the database refuses a second open row for the same person and event', async () => {
    const e = await newEvent();
    const sid = sidOf(await start(e.id));
    const again = await liveRepo.insertLive({
      eventId: e.id,
      mime: 'audio/webm',
      uploadedBy: (await rowOf(sid)).uploadedBy as string,
      deleteRawAfter: new Date(),
      consentConfirmedAt: new Date(),
    });
    expect(again).toBeNull();
  });
});

describe('a chunk row that cannot be written', () => {
  it('deletes the stored object again and answers an error', async () => {
    const insert = spyOn(liveRepo, 'insertChunk').mockImplementationOnce(async () => {
      throw new Error('db down');
    });
    try {
      const e = await newEvent();
      const sid = sidOf(await start(e.id));
      expect((await part(e.id, sid, 0, webm(1))).status).toBe(500);
      expect(await chunksOf(sid, 'part')).toHaveLength(0);
      expect(fake.objects.size).toBe(0);
      expect((await part(e.id, sid, 0, webm(1))).status).toBe(204); // the resend is stored
    } finally {
      insert.mockRestore();
    }
  });
});

describe('finish with speaker separation', () => {
  const said = [
    { speaker: 1, startMs: 0, endMs: 900, text: 'Selamat pagi.' },
    { speaker: 2, startMs: 1000, endMs: 2000, text: 'Kita mulai.' },
  ];

  it('every piece failed but separation worked: the transcript comes from the speakers', async () => {
    let during: string | undefined;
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
    diarize.mockImplementation(async () => {
      during = (await rowOf(sid)).status;
      return {
        utterances: said,
        speakerCount: 2,
        durationSeconds: 2,
        language: 'id',
        cfg: {} as never,
      };
    });
    await finish(e.id, sid, { pieces: 1, parts: 1, durationSeconds: 30 });
    await settleRecordings();
    expect(during).toBe('pending'); // never a transient empty `done` while separating
    expect(run).toHaveBeenCalledTimes(2); // the failed piece was retried once at finish
    const v = await one(e.id, sid);
    expect(v).toMatchObject({ status: 'done', transcript: 'Selamat pagi. Kita mulai.' });
    expect(v.speakers).toMatchObject({ status: 'done', count: 2 });
    expect(diarize.mock.calls[0]?.[2]).toEqual({ maxWaitMs: speakersWaitMs(30) });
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
    expect(v.transcript).toBeNull();
    expect(v).toMatchObject({
      status: 'failed',
      errorCode: 'TRANSCRIBE_FAILED',
      rawAvailable: true,
    });
    expect(v.playable).toBe(true);
  });

  it('a retry while the separation is stale-pending reruns only the separation', async () => {
    speakersOn.mockImplementation(async () => true);
    diarize.mockImplementation(async () => {
      throw new Error('process died'); // test-only: stands in for a job lost with its process
    });
    const e = await newEvent();
    const sid = sidOf(await start(e.id));
    await piece(e.id, sid, 0);
    await part(e.id, sid, 0, webm(1));
    await finish(e.id, sid, { pieces: 1, parts: 1, durationSeconds: 30 });
    await settleRecordings();
    await db
      .update(eventNoteSource)
      .set({
        speakersStatus: 'pending',
        speakersStartedAt: new Date(Date.now() - NOTE_SPEAKERS_STUCK_MS - 60_000),
      })
      .where(eq(eventNoteSource.id, sid));
    diarize.mockImplementation(async () => ({
      utterances: said,
      speakerCount: 2,
      durationSeconds: 2,
      language: 'id',
      cfg: {} as never,
    }));
    const calls = run.mock.calls.length;
    expect((await retry(e.id, sid)).status).toBe(202);
    await settleRecordings();
    expect(run.mock.calls.length).toBe(calls); // no new plain text
    const v = await one(e.id, sid);
    expect(v).toMatchObject({ status: 'done', transcript: TEXTS[0] });
    expect(v.speakers).toMatchObject({ status: 'done', count: 2 });
  });
});
