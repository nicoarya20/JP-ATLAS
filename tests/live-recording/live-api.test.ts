import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import {
  finishLiveRecording,
  isChunksMissing,
  liveChunkSender,
  recordingAudioUrl,
  saveSpeakerNames,
  startLiveRecording,
  uploadLivePart,
} from '../../app/lib/events-recordings-live-api';

type Call = { url: string; init: RequestInit };
const realFetch = globalThis.fetch;
let calls: Call[];
let reply: () => Response;

beforeEach(() => {
  calls = [];
  reply = () => new Response('{"source":{"id":"s1","status":"recording"}}', { status: 201 });
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return reply();
  }) as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

const BASE = '/api/app/events/e%201/note/recordings';

describe('events-recordings-live-api', () => {
  test('start posts consent and mime to /live', async () => {
    const { source, resumed } = await startLiveRecording('e 1', {
      consent: true,
      mime: 'audio/webm',
    });
    expect(source.id).toBe('s1');
    expect(resumed).toBe(false);
    expect(calls[0].url).toBe(`${BASE}/live`);
    expect(calls[0].init.method).toBe('POST');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ consent: true, mime: 'audio/webm' });
  });

  test('a 200 from start means the server handed back an open session', async () => {
    reply = () => new Response('{"source":{"id":"s0","status":"recording"}}', { status: 200 });
    const { source, resumed } = await startLiveRecording('e 1', {
      consent: true,
      mime: 'audio/webm',
    });
    expect(source.id).toBe('s0');
    expect(resumed).toBe(true);
  });

  test('a repeated piece (200) counts as stored like a new one (202)', async () => {
    reply = () => new Response('{"seq":3}', { status: 200 });
    const send = liveChunkSender('e 1', 's1');
    await send({ sourceId: 's1', kind: 'piece', seq: 3, startMs: 0, blob: new Blob(['a']) });
    expect(calls).toHaveLength(1);
  });

  test('piece sender sends multipart with file and startMs to the seq path', async () => {
    reply = () => new Response('{}', { status: 202 });
    await liveChunkSender(
      'e 1',
      's1',
    )({ sourceId: 's1', kind: 'piece', seq: 3, startMs: 59_000.4, blob: new Blob(['a']) });
    expect(calls[0].url).toBe(`${BASE}/s1/live/pieces/3`);
    expect(calls[0].init.method).toBe('PUT');
    const form = calls[0].init.body as FormData;
    expect(form.get('startMs')).toBe('59000');
    expect(form.get('file')).toBeInstanceOf(Blob);
  });

  test('part sender puts the raw blob and tolerates 204', async () => {
    reply = () => new Response(null, { status: 204 });
    const blob = new Blob(['p'], { type: 'audio/webm' });
    await liveChunkSender('e 1', 's1')({ sourceId: 's1', kind: 'part', seq: 0, blob });
    expect(calls[0].url).toBe(`${BASE}/s1/live/parts/0`);
    expect(calls[0].init.body).toBe(blob);
  });

  test('finish posts the counts; a 409 CHUNKS_MISSING returns the missing lists', async () => {
    reply = () => new Response('{"source":{"id":"s1","status":"pending"}}', { status: 202 });
    const done = await finishLiveRecording('e 1', 's1', {
      pieces: 4,
      parts: 20,
      durationSeconds: 120,
      acceptGaps: true,
    });
    expect(calls[0].url).toBe(`${BASE}/s1/live/finish`);
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      pieces: 4,
      parts: 20,
      durationSeconds: 120,
      acceptGaps: true,
    });
    expect(done.ok && done.source.status).toBe('pending');
    reply = () =>
      new Response(
        '{"error":"x","code":"CHUNKS_MISSING","status":409,"requestId":"r","missing":{"pieces":[2],"parts":[0,5]}}',
        { status: 409, headers: { 'content-type': 'application/json' } },
      );
    const res = await finishLiveRecording('e 1', 's1', {
      pieces: 1,
      parts: 1,
      durationSeconds: 1,
    });
    expect(res).toEqual({ ok: false, missing: { pieces: [2], parts: [0, 5] } });
    expect(isChunksMissing(new Error('x'))).toBe(false);
  });

  test('any other 409 from finish is thrown', async () => {
    reply = () =>
      new Response('{"error":"x","code":"NOT_RECORDING","status":409}', { status: 409 });
    const err = await finishLiveRecording('e 1', 's1', {
      pieces: 1,
      parts: 1,
      durationSeconds: 1,
    }).catch((e) => e);
    expect(err.status).toBe(409);
    expect(isChunksMissing(err)).toBe(false);
  });

  test('speaker names are PUT as { names } and the audio URL sits under the recording', async () => {
    reply = () => new Response('{"source":{"id":"s1","status":"done"}}', { status: 200 });
    const src = await saveSpeakerNames('e 1', 's1', { '1': 'Budi', '2': '' });
    expect(src.id).toBe('s1');
    expect(calls[0].url).toBe(`${BASE}/s1/speakers`);
    expect(calls[0].init.method).toBe('PUT');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ names: { '1': 'Budi', '2': '' } });
    expect(recordingAudioUrl('e 1', 's1')).toBe(`${BASE}/s1/audio`);
  });

  test('a 4xx from a part upload carries its status for the queue', async () => {
    reply = () => new Response('{"error":"x","code":"TOO_LARGE","status":413}', { status: 413 });
    const err = await uploadLivePart('e 1', 's1', 0, new Blob(['p'])).catch((e) => e);
    expect(err.status).toBe(413);
  });

  test('a 409 NOT_RECORDING from a piece upload throws instead of counting as stored', async () => {
    reply = () =>
      new Response('{"error":"x","code":"NOT_RECORDING","status":409}', { status: 409 });
    const send = liveChunkSender('e 1', 's1');
    const err = await send({ sourceId: 's1', kind: 'piece', seq: 1, blob: new Blob(['a']) }).catch(
      (e) => e,
    );
    expect(err.status).toBe(409);
    expect(err.code).toBe('NOT_RECORDING');
  });
});
