/**
 * Shared harness of the live recording API suites: router, fake storage, AI spies, a host and a
 * guest in one project, the hooks that reset them, and request helpers for each endpoint.
 * Call `liveHarness(tag)` once at the top of a test file.
 */
import { afterAll, afterEach, beforeAll, beforeEach, spyOn } from 'bun:test';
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
import { settleRecordings } from '../../server/event/note-recordings.jobs';
import { createEventFactory } from '../event/factory.event';
import { installLiveStorage, webm } from '../event/support.note-live';
import { type Json, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

// test-only: piece n (WebM bytes ending in n) is heard as TEXTS[n]; pieces 0/1 overlap by 3 words.
export const TEXTS = [
  'Selamat pagi, kita bahas anggaran',
  'kita bahas anggaran tahun depan.',
  'Setuju.',
];

export type Out = { status: number; body: Json };

/** Sets up one live recording suite; `tag` keeps its users and events apart from other files. */
export function liveHarness(tag: string) {
  const auth = installAuthSpies();
  const cleaner = createCleaner();
  const f = createFactory(cleaner, { tag });
  const events = createEventFactory({ tag: `${tag}-t`, now: () => new Date() });
  const fake = installLiveStorage();
  const router = new Elysia({ prefix: '/api/app/events' })
    .use(eventRecordingsApi)
    .use(eventRecordingsLiveApi);
  const run = spyOn(transcribeMod, 'transcribeAudio');
  const audioOn = spyOn(aiResolve, 'isMeetingAudioAvailable');
  const speakersOn = spyOn(diarizeMod, 'isSpeakerSeparationAvailable');
  const diarize = spyOn(diarizeMod, 'diarizeAudio');
  const textOf = async (audio: Blob) => {
    const b = new Uint8Array(await audio.arrayBuffer());
    return TEXTS[b[b.length - 1] ?? 0] ?? '';
  };
  const users = {} as { host: TestUser; guest: TestUser; project: TestProject };

  beforeAll(async () => {
    await cleaner.shared(async () => {
      users.host = await f.user();
      users.guest = await f.user();
      users.project = await f.project({ lead: users.host, members: [[users.guest, 'member']] });
    });
  });
  beforeEach(() => {
    auth.as(users.host);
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

  async function send(method: string, path: string, body?: BodyInit, type?: string): Promise<Out> {
    const headers = type ? { 'content-type': type } : undefined;
    const res = await router.handle(
      new Request(`http://localhost/api/app/events${path}`, { method, body, headers }),
    );
    const text = await res.text();
    const json = res.headers.get('content-type')?.includes('json');
    return { status: res.status, body: text && json ? (JSON.parse(text) as Json) : {} };
  }
  const rec = (eventId: string, rest = '') => `/${eventId}/note/recordings${rest}`;

  return {
    auth,
    fake,
    run,
    audioOn,
    speakersOn,
    diarize,
    users,
    send,
    newEvent: () =>
      events.event({ creator: users.host, project: users.project, guests: [users.guest] }),
    start: (eventId: string, body: Json = { consent: true, mime: 'audio/webm;codecs=opus' }) =>
      send('POST', rec(eventId, '/live'), JSON.stringify(body), 'application/json'),
    piece(eventId: string, sid: string, seq: number, bytes = webm(seq), startMs = seq * 30_000) {
      const form = new FormData();
      form.append('file', new Blob([bytes as BlobPart]), 'p.webm');
      form.append('startMs', String(startMs));
      return send('PUT', rec(eventId, `/${sid}/live/pieces/${seq}`), form);
    },
    part: (eventId: string, sid: string, seq: number, bytes: Uint8Array) =>
      send('PUT', rec(eventId, `/${sid}/live/parts/${seq}`), bytes as BodyInit, 'audio/webm'),
    finish: (eventId: string, sid: string, body: Json) =>
      send('POST', rec(eventId, `/${sid}/live/finish`), JSON.stringify(body), 'application/json'),
    retry: (eventId: string, sid: string) => send('POST', rec(eventId, `/${sid}/transcribe`)),
    one: async (eventId: string, sid: string) =>
      (await send('GET', rec(eventId, `/${sid}`))).body.source as Json,
    chunksOf: (sid: string, kind: 'piece' | 'part') =>
      db
        .select()
        .from(eventNoteLiveChunk)
        .where(and(eq(eventNoteLiveChunk.sourceId, sid), eq(eventNoteLiveChunk.kind, kind))),
    rowOf: async (sid: string) =>
      (await db.select().from(eventNoteSource).where(eq(eventNoteSource.id, sid)))[0],
    sidOf: (r: Out) => (r.body.source as Json).id as string,
  };
}
