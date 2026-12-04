/**
 * The live session controller without React: fake microphone, MediaRecorder, AudioContext and API.
 * Start/pause/resume/stop, one session per tab, a refused chunk while recording (skip keeps recording),
 * finishing, abandoning on unmount, and the pending-insert marker in browser storage.
 */
import '../support/dom-env';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import {
  clearAllPending,
  readPending,
  writePending,
} from '../../app/components/events/live-recording.session';
import { createLiveController } from '../../app/components/recording/live-session.controller';
import { holdsSession } from '../../app/components/recording/record-anywhere.context';
import { setupDomFile } from '../support/dom-render';

setupDomFile();

const A = { eventId: 'c-a', title: 'Rapat A' }; // test-only
const B = { eventId: 'c-b', title: 'Rapat B' }; // test-only
const SOURCE = { id: 's1', status: 'recording', origin: 'live' }; // test-only
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

const g = globalThis as Record<string, unknown>;
const realFetch = globalThis.fetch;
let urls: string[];
let refuseParts: boolean;
let finishBodies: unknown[];

const recorders: FakeRecorder[] = [];
class FakeRecorder {
  constructor() {
    recorders.push(this);
  }
  static isTypeSupported = () => true;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() {}
  requestData() {}
  pause() {}
  resume() {}
  stop() {
    setTimeout(() => {
      this.ondataavailable?.({ data: new Blob(['audio'], { type: 'audio/webm' }) });
      this.onstop?.();
    }, 0);
  }
}
class FakeAudioContext {
  createAnalyser = () => ({ fftSize: 0, getFloatTimeDomainData: () => undefined });
  createMediaStreamSource = () => ({ connect: () => undefined });
  close = () => Promise.resolve();
}

const tick = (ms = 30) => Bun.sleep(ms);
const make = () => {
  const cb = {
    onFinished: mock(() => {}),
    onDiscarded: mock(() => {}),
    onDiscardFailed: mock(() => {}),
  };
  return { ctl: createLiveController(cb), cb };
};

beforeEach(() => {
  urls = [];
  finishBodies = [];
  recorders.length = 0;
  refuseParts = false;
  localStorage.clear();
  g.MediaRecorder = FakeRecorder;
  g.AudioContext = FakeAudioContext;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      mediaDevices: {
        getUserMedia: async () => ({ getTracks: () => [{ stop: () => undefined }] }),
      },
    },
  });
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    urls.push(`${init.method ?? 'GET'} ${url}`);
    if (url.endsWith('/live')) return json(201, { source: SOURCE });
    if (url.includes('/pieces/')) return json(202, { seq: 0 });
    if (url.includes('/parts/'))
      return refuseParts
        ? json(413, { error: 'x', code: 'FILE_TOO_LARGE' })
        : new Response(null, { status: 204 });
    if (url.endsWith('/finish')) finishBodies.push(init.body);
    if (url.endsWith('/finish')) return json(202, { source: { ...SOURCE, status: 'pending' } });
    return json(404, { error: 'x', code: 'NOT_FOUND' });
  }) as unknown as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  g.MediaRecorder = undefined;
  g.AudioContext = undefined;
});

describe('live session controller', () => {
  test('start records, pause and resume switch the phase', async () => {
    const { ctl } = make();
    await ctl.start(A);
    expect(ctl.getSnapshot()).toMatchObject({ target: A, phase: { kind: 'recording' } });
    ctl.pause();
    expect(ctl.getSnapshot().phase.kind).toBe('paused');
    ctl.resume();
    expect(ctl.getSnapshot().phase.kind).toBe('recording');
    ctl.abandon();
  });

  test('another event cannot start while a session runs; its target stays', async () => {
    const { ctl } = make();
    await ctl.start(A);
    await ctl.start(B);
    expect(ctl.getSnapshot().target).toEqual(A);
    expect(urls.filter((u) => u.endsWith('/live'))).toHaveLength(1);
    ctl.abandon();
  });

  test('finishNow stops, sends and resolves true with the finished row', async () => {
    const { ctl, cb } = make();
    await ctl.start(A);
    const done = await ctl.finishNow();
    expect(done).toBe(true);
    expect(ctl.getSnapshot().phase.kind).toBe('processing');
    expect(cb.onFinished).toHaveBeenCalledTimes(1);
    expect(urls.filter((u) => u.endsWith('/finish'))).toHaveLength(1);
  });

  test('a refused chunk while recording sets haltedLive; skipping keeps recording and finishes with gaps', async () => {
    refuseParts = true;
    const { ctl } = make();
    await ctl.start(A);
    // The continuous recorder hands over a part while recording; the server refuses it for good.
    for (const r of recorders)
      r.ondataavailable?.({ data: new Blob(['x'], { type: 'audio/webm' }) });
    await tick();
    expect(ctl.getSnapshot()).toMatchObject({ haltedLive: true, phase: { kind: 'recording' } });
    await ctl.skipRefused();
    expect(ctl.getSnapshot()).toMatchObject({ haltedLive: false, phase: { kind: 'recording' } });
    refuseParts = false;
    expect(await ctl.finishNow()).toBe(true);
    const finish = JSON.parse(String(finishBodies.at(-1)));
    expect(finish.acceptGaps).toBe(true);
  });

  test('abandon stops the recorder and keeps the remembered meta for a later finish', async () => {
    const { ctl } = make();
    await ctl.start(A);
    ctl.abandon();
    await tick();
    expect(localStorage.getItem('live-recording:c-a')).toContain('"sourceId":"s1"');
    expect(urls.some((u) => u.endsWith('/finish'))).toBe(false);
  });

  test('pending inserts are stored per event and forgotten after 24 hours', () => {
    const now = Date.now();
    writePending('c-a', { sourceId: 's1', at: now });
    writePending('c-b', { sourceId: 's2', at: now - 25 * 3_600_000 });
    expect(Object.keys(readPending(now))).toEqual(['c-a']);
    writePending('c-a', null);
    expect(readPending(now)).toEqual({});
  });

  test('pending inserts keep their title when another entry is written or removed', () => {
    const now = Date.now();
    writePending('c-a', { sourceId: 's1', at: now, title: 'Rapat A' });
    writePending('c-b', { sourceId: 's2', at: now });
    expect(readPending(now)['c-a']?.title).toBe('Rapat A');
    clearAllPending();
    expect(readPending(now)).toEqual({});
  });

  test('a recorder that fails to start leaves no session behind, so the dialog can be reset', async () => {
    g.AudioContext = class {
      constructor() {
        throw new Error('no audio');
      }
    };
    const { ctl } = make();
    await ctl.start(A);
    expect(ctl.getSnapshot().phase.kind).toBe('failed');
    ctl.reset();
    expect(ctl.getSnapshot()).toMatchObject({ target: null, phase: { kind: 'consent' } });
  });

  test('abandon while the microphone is still being asked stops the stream and opens no session', async () => {
    let allow: () => void = () => {};
    const stopped = mock(() => {});
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        mediaDevices: {
          getUserMedia: () =>
            new Promise((resolve) => {
              allow = () => resolve({ getTracks: () => [{ stop: stopped }] });
            }),
        },
      },
    });
    const { ctl } = make();
    const starting = ctl.start(A);
    ctl.abandon();
    allow();
    await starting;
    expect(stopped).toHaveBeenCalledTimes(1);
    expect(urls.some((u) => u.endsWith('/live'))).toBe(false);
    expect(ctl.getSnapshot().phase.kind).not.toBe('recording');
  });

  test('a failed phase without a session does not count as holding one', () => {
    expect(holdsSession({ kind: 'failed', message: 'x', resumable: false })).toBe(false);
    expect(holdsSession({ kind: 'failed', message: 'x', resumable: true })).toBe(true);
    expect(holdsSession({ kind: 'paused' })).toBe(true);
    expect(holdsSession({ kind: 'processing' })).toBe(false);
  });
});
