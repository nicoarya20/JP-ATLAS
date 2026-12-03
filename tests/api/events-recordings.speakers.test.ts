/**
 * Two-stage meeting recordings: Groq plain text (stubbed `transcribeAudio`), then speaker separation
 * through a real `meeting_speakers` slot whose AssemblyAI answers are scripted at the fetch level.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { eq } from 'drizzle-orm';
import { Elysia } from 'elysia';
import { invalidateAiSlots } from '../../server/ai/ai.resolve';
import * as transcribeMod from '../../server/ai/ai.run.transcribe';
import { upsertSlot } from '../../server/ai/ai.slots.repo';
import { meetingAiLimiter } from '../../server/ai/meeting-photo.service';
import { eventRecordingsApi } from '../../server/api/app-events.recordings';
import { db } from '../../server/db';
import { aiProviderSlot, aiUsageEvent, eventNoteSource, user } from '../../server/db/schema';
import { settleRecordings } from '../../server/event/note-recordings.jobs';
import {
  GROQ_MAX_AUDIO_BYTES,
  NOTE_AUDIO_MAX_BYTES,
} from '../../server/event/note-recordings.storage';
import { NOTE_SPEAKERS_STUCK_MS, speakersStuckMs } from '../../server/event/note-speakers.format';
import { claimSpeakers, setSpeakersDone } from '../../server/event/note-speakers.repo';
import { logger } from '../../server/logger';
import { createEventFactory } from '../event/factory.event';
import { installFakeStorage } from '../event/support.note-sources';
import { installProviderStub, jsonResponse, type ProviderCall } from '../support/ai';
import { purgeLedgerForFeatureSlots } from '../support/ai.ledger-cleanup';
import { type Json, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const MASTER = 'SIMPLE_PM_AI_MASTER_KEY';
const SLOT_ACTOR = 'evrs-slot-actor'; // test-only
const SLOT_MODEL = 'evrs-aai-model'; // test-only
const GROQ_TEXT = 'Rapat setuju anggaran.'; // test-only
const savedMaster = process.env[MASTER];

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evrs' });
const events = createEventFactory({ tag: 'evrs-t', now: () => new Date() });
const fake = installFakeStorage();
const provider = installProviderStub();
const router = new Elysia({ prefix: '/api/app/events' }).use(eventRecordingsApi);
const run = spyOn(transcribeMod, 'transcribeAudio');

const MP3 = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 1, 2]);
const COMPLETED = {
  status: 'completed',
  audio_duration: 61,
  utterances: [
    { speaker: 'A', start: 0, end: 900, text: 'Selamat pagi.' },
    { speaker: 'B', start: 1000, end: 2000, text: 'Kita mulai.' },
  ],
};

/** AssemblyAI: upload, create, then `final` on the first poll; DELETE answers 200. */
function assemblyAi(final: unknown) {
  provider.on((call: ProviderCall) => {
    if (call.init.method === 'DELETE') return jsonResponse({ id: 'tr_1' });
    if (call.url.endsWith('/v2/upload')) return jsonResponse({ upload_url: 'https://u.test/1' });
    if (call.init.method === 'POST') return jsonResponse({ id: 'tr_1', status: 'queued' });
    return jsonResponse(final);
  });
}

async function upload(eventId: string, bytes: Uint8Array = MP3) {
  const form = new FormData();
  form.append('file', new Blob([bytes as BlobPart]), 'rapat.mp3');
  form.append('consent', 'true');
  const res = await router.handle(
    new Request(`http://localhost/api/app/events/${eventId}/note/recordings`, {
      method: 'POST',
      body: form,
    }),
  );
  return { status: res.status, body: (await res.json()) as Json };
}
async function view(eventId: string, id: string): Promise<Json> {
  const res = await router.handle(
    new Request(`http://localhost/api/app/events/${eventId}/note/recordings/${id}`),
  );
  return ((await res.json()) as Json).source as Json;
}

/** GET of one recording's speakers, or of the event's list. */
async function get(path: string): Promise<{ status: number; body: Json }> {
  const res = await router.handle(new Request(`http://localhost/api/app/events/${path}`));
  return { status: res.status, body: (await res.json()) as Json };
}

async function dropSlot() {
  await purgeLedgerForFeatureSlots(['meeting_speakers']);
  await db.delete(aiUsageEvent).where(eq(aiUsageEvent.model, SLOT_MODEL));
  await db.delete(aiProviderSlot).where(eq(aiProviderSlot.feature, 'meeting_speakers'));
  invalidateAiSlots();
}
async function addSlot() {
  await upsertSlot(
    {
      feature: 'meeting_speakers',
      role: 'primary',
      adapter: 'assemblyai_transcription',
      preset: 'assemblyai',
      baseUrl: 'http://localhost:8093',
      model: SLOT_MODEL,
      apiKey: 'aai-test-key-not-real', // test-only
    },
    SLOT_ACTOR,
  );
  invalidateAiSlots();
}

let host: TestUser;
let guest: TestUser;
let project: TestProject;

beforeAll(async () => {
  process.env[MASTER] = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
  await db
    .insert(user)
    .values({ id: SLOT_ACTOR, name: 'Slot', email: 'evrs-slot@example.test', emailVerified: true })
    .onConflictDoNothing();
  await cleaner.shared(async () => {
    host = await f.user();
    guest = await f.user();
    project = await f.project({ lead: host, members: [[guest, 'member']] });
  });
});
beforeEach(async () => {
  auth.as(host);
  resetApiLimiters();
  meetingAiLimiter.reset();
  fake.enabled = true;
  fake.objects.clear();
  run.mockReset();
  run.mockImplementation(async () => ({ text: GROQ_TEXT, durationSeconds: 61, cfg: {} as never }));
  await dropSlot();
});
afterEach(async () => {
  await settleRecordings();
  await events.flush();
});
afterAll(async () => {
  run.mockRestore();
  fake.restore();
  await dropSlot();
  await db.delete(user).where(eq(user.id, SLOT_ACTOR));
  if (savedMaster === undefined) delete process.env[MASTER];
  else process.env[MASTER] = savedMaster;
  await events.flush();
  await cleaner.flushAll();
});

const newEvent = () => events.event({ creator: host, project, guests: [guest] });

describe('upload without a meeting_speakers slot', () => {
  it('keeps today’s behaviour: done with the Groq text and no speakers', async () => {
    const e = await newEvent();
    const r = await upload(e.id);
    expect(r.status).toBe(202);
    expect((r.body.source as Json).origin).toBe('upload');
    await settleRecordings();
    const v = await view(e.id, (r.body.source as Json).id as string);
    expect(v).toMatchObject({ status: 'done', transcript: GROQ_TEXT, speakers: null });
    expect(v.playable).toBe(true);
    expect(provider.calls).toHaveLength(0);
  });

  it('says to use Rekam rapat when the file is over the upload limit', async () => {
    const e = await newEvent();
    const big = new Uint8Array(NOTE_AUDIO_MAX_BYTES + 1);
    big.set(MP3);
    const r = await upload(e.id, big);
    expect([r.status, r.body.code]).toEqual([413, 'FILE_TOO_LARGE']);
    expect(String(r.body.error)).toContain('Rekam rapat');
  });

  it('rejects a file over Groq’s limit before storing it, naming the slot', async () => {
    const e = await newEvent();
    const mid = new Uint8Array(GROQ_MAX_AUDIO_BYTES + 5 * 1024 * 1024);
    mid.set(MP3);
    const r = await upload(e.id, mid);
    expect([r.status, r.body.code]).toEqual([409, 'SPEAKERS_REQUIRED']);
    expect(String(r.body.error)).toContain('AI Pemisah pembicara');
    expect(fake.objects.size).toBe(0);
    expect(run).not.toHaveBeenCalled();
    expect(
      await db.select().from(eventNoteSource).where(eq(eventNoteSource.eventId, e.id)),
    ).toHaveLength(0);
  });

  it('accepts exactly Groq’s limit without the slot, through Groq as before', async () => {
    const e = await newEvent();
    const edge = new Uint8Array(GROQ_MAX_AUDIO_BYTES);
    edge.set(MP3);
    const r = await upload(e.id, edge);
    expect(r.status).toBe(202);
    await settleRecordings();
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe('upload over Groq’s limit with a meeting_speakers slot', () => {
  it('skips Groq and builds the text from the utterances', async () => {
    await addSlot();
    assemblyAi(COMPLETED);
    const e = await newEvent();
    const mid = new Uint8Array(GROQ_MAX_AUDIO_BYTES + 5 * 1024 * 1024);
    mid.set(MP3);
    const r = await upload(e.id, mid);
    expect(r.status).toBe(202);
    await settleRecordings();
    const v = await view(e.id, (r.body.source as Json).id as string);
    expect(run).not.toHaveBeenCalled();
    expect(v).toMatchObject({
      status: 'done',
      transcript: 'Selamat pagi.\nKita mulai.',
      durationSeconds: 61,
    });
    expect(v.speakers).toMatchObject({ status: 'done', count: 2 });
  });

  it('keeps a long-running row fresh for the scaled window, then lets it be retried', async () => {
    await addSlot();
    assemblyAi(COMPLETED);
    const e = await newEvent();
    const mid = new Uint8Array(GROQ_MAX_AUDIO_BYTES + 5 * 1024 * 1024);
    mid.set(MP3);
    const r = await upload(e.id, mid);
    await settleRecordings();
    const id = (r.body.source as Json).id as string;
    const setAge = (minutes: number) =>
      db
        .update(eventNoteSource)
        .set({ status: 'pending', updatedAt: new Date(Date.now() - minutes * 60_000) })
        .where(eq(eventNoteSource.id, id));
    const retry = () =>
      router.handle(
        new Request(`http://localhost/api/app/events/${e.id}/note/recordings/${id}/transcribe`, {
          method: 'POST',
        }),
      );
    // Past the short window (10 min) but inside the scaled one: still running, retry refused.
    await setAge(15);
    expect((await view(e.id, id)).stale).toBe(false);
    expect((await retry()).status).toBe(409);
    // Past the scaled window (45 min wait + upload slack): dead, retry takes it over.
    await setAge(60);
    expect((await view(e.id, id)).stale).toBe(true);
    expect((await retry()).status).toBe(202);
    await settleRecordings();
    expect(await view(e.id, id)).toMatchObject({ status: 'done', stale: false });
    expect(run).not.toHaveBeenCalled();
  });

  it('answers 413 above the 50 MB limit even with the slot set up', async () => {
    await addSlot();
    const e = await newEvent();
    const big = new Uint8Array(NOTE_AUDIO_MAX_BYTES + 1);
    big.set(MP3);
    const r = await upload(e.id, big);
    expect([r.status, r.body.code]).toEqual([413, 'FILE_TOO_LARGE']);
    expect(provider.calls).toHaveLength(0);
  });
});

describe('upload with a meeting_speakers slot', () => {
  it('replaces nothing until separation is done, then shows numbered speakers', async () => {
    await addSlot();
    assemblyAi(COMPLETED);
    const info = spyOn(logger, 'info');
    const e = await newEvent();
    const r = await upload(e.id);
    expect(r.status).toBe(202);
    await settleRecordings();
    const v = await view(e.id, (r.body.source as Json).id as string);
    expect(v.status).toBe('done');
    expect(v.transcript).toBe(GROQ_TEXT);
    expect(v.speakers).toEqual({
      status: 'done',
      stale: false,
      count: 2,
      names: {},
      errorCode: null,
    });
    // The utterances come only from GET /:sid/speakers, never in a list.
    const list = await get(`${e.id}/note/recordings`);
    expect(JSON.stringify(list.body)).not.toContain('Selamat pagi');
    const one = await get(`${e.id}/note/recordings/${v.id}/speakers`);
    expect(one.status).toBe(200);
    expect(one.body.speakers).toEqual({
      utterances: [
        { speaker: 1, startMs: 0, endMs: 900, text: 'Selamat pagi.' },
        { speaker: 2, startMs: 1000, endMs: 2000, text: 'Kita mulai.' },
      ],
      names: {},
      count: 2,
    });
    // The stored file went to AssemblyAI, and the transcript was then deleted there.
    const sent = provider.calls.find((c) => c.url.endsWith('/v2/upload'));
    if (!sent) throw new Error('AssemblyAI upload was not called');
    expect(new Uint8Array(await (sent.init.body as Blob).arrayBuffer())).toEqual(MP3);
    expect(provider.calls.some((c) => c.init.method === 'DELETE')).toBe(true);
    // No log line carries transcript text.
    const logged = JSON.stringify(info.mock.calls);
    info.mockRestore();
    expect(logged).not.toContain('Selamat pagi');
    expect(logged).not.toContain(GROQ_TEXT);
  });

  it('keeps the Groq text and marks speakers failed when AssemblyAI fails', async () => {
    await addSlot();
    assemblyAi({ status: 'error', error: 'no audio' });
    const e = await newEvent();
    const r = await upload(e.id);
    await settleRecordings();
    const v = await view(e.id, (r.body.source as Json).id as string);
    expect(v).toMatchObject({ status: 'done', transcript: GROQ_TEXT });
    expect(v.speakers).toMatchObject({ status: 'failed', errorCode: 'AI_UNAVAILABLE' });
    const one = await get(`${e.id}/note/recordings/${v.id}/speakers`);
    expect([one.status, one.body.code]).toEqual([409, 'WRONG_STATE']);
  });

  it('does not separate when the plain text failed', async () => {
    await addSlot();
    run.mockImplementation(async () => {
      throw new Error('groq down');
    });
    const e = await newEvent();
    const r = await upload(e.id);
    await settleRecordings();
    const v = await view(e.id, (r.body.source as Json).id as string);
    expect(v).toMatchObject({ status: 'failed', speakers: null });
    expect(provider.calls).toHaveLength(0);
  });
});

describe('stale separation and claims', () => {
  it('a pending separation past the threshold is stale and can be claimed again', async () => {
    const e = await newEvent();
    const r = await upload(e.id);
    await settleRecordings();
    const id = (r.body.source as Json).id as string;
    // The stuck window grows with the audio length (see speakersWaitMs).
    const seconds = (await view(e.id, id)).durationSeconds as number | null;
    const old = new Date(Date.now() - speakersStuckMs(seconds) - 1000);
    await db
      .update(eventNoteSource)
      .set({ speakersStatus: 'pending', speakersStartedAt: old })
      .where(eq(eventNoteSource.id, id));
    expect((await view(e.id, id)).speakers).toMatchObject({ status: 'pending', stale: true });
    // The old job lost the row: its late result is not written.
    const fresh = await claimSpeakers(e.id, id, NOTE_SPEAKERS_STUCK_MS);
    expect(fresh).toBeInstanceOf(Date);
    expect(await claimSpeakers(e.id, id, NOTE_SPEAKERS_STUCK_MS)).toBeNull();
    expect(await setSpeakersDone(id, old, { utterances: [], speakerCount: 0 })).toBe(false);
    expect(
      await setSpeakersDone(id, fresh as Date, {
        utterances: [{ speaker: 1, startMs: 0, endMs: 1, text: 'x' }],
        speakerCount: 1,
      }),
    ).toBe(true);
    expect((await view(e.id, id)).speakers).toMatchObject({ status: 'done', count: 1 });
  });

  it('a retry is refused while separation is still running', async () => {
    const e = await newEvent();
    const r = await upload(e.id);
    await settleRecordings();
    const id = (r.body.source as Json).id as string;
    await db
      .update(eventNoteSource)
      .set({ speakersStatus: 'pending', speakersStartedAt: new Date() })
      .where(eq(eventNoteSource.id, id));
    const res = await router.handle(
      new Request(`http://localhost/api/app/events/${e.id}/note/recordings/${id}/transcribe`, {
        method: 'POST',
      }),
    );
    expect(res.status).toBe(409);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
