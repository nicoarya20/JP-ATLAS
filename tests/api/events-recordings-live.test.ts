/**
 * Live meeting recording (`/api/app/events/:id/note/recordings/live*`): start and resume, pieces
 * and parts (idempotent per seq), finish with missing chunks and gaps, the joined text and file.
 */
import { describe, expect, it, spyOn } from 'bun:test';
import { eq } from 'drizzle-orm';
import { db } from '../../server/db';
import { eventNoteSource } from '../../server/db/schema';
import {
  LIVE_MAX_DURATION_MS,
  LIVE_PART_MAX_BYTES,
  LIVE_PIECE_MAX_BYTES,
} from '../../server/event/note-live.dto';
import { settleRecordings } from '../../server/event/note-recordings.jobs';
import { NOTE_AUDIO_MAX_PER_EVENT } from '../../server/event/note-recordings.storage';
import * as repo from '../../server/event/note-sources.repo';
import { logger } from '../../server/logger';
import { concat, webm } from '../event/support.note-live';
import { PNG } from '../event/support.note-sources';
import type { Json } from '../support/api';
import { liveHarness, TEXTS } from './support.recordings-live';

const h = liveHarness('evlv');
const {
  auth,
  fake,
  run,
  audioOn,
  users,
  newEvent,
  start,
  piece,
  part,
  finish,
  one,
  chunksOf,
  sidOf,
} = h;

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
    auth.as(users.guest);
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
        uploadedBy: users.host.id,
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
    auth.as(users.guest);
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
