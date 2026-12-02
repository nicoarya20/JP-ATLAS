import { describe, expect, test } from 'bun:test';
import {
  LEVEL_POLL_MS,
  MAX_RECORDING_MS,
  PART_TIMESLICE_MS,
  pickMimeType,
  type RecorderDeps,
  type RecorderEvent,
  startLiveRecorder,
} from '../../app/lib/live-recording/recorder';
import {
  FORCED_CUT_MS,
  MIN_CUT_MS,
  MIN_SILENCE_MS,
  OVERLAP_MS,
} from '../../app/lib/live-recording/silence-cutter';

const MIME = 'audio/webm;codecs=opus';

function harness() {
  let now = 0;
  let level = 0.2;
  let tick: () => void = () => {};
  const recorders: FakeRecorder[] = [];
  class FakeRecorder {
    state: 'inactive' | 'recording' = 'inactive';
    timeslice?: number;
    ondataavailable: ((e: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    constructor() {
      recorders.push(this);
    }
    start(timeslice?: number) {
      this.state = 'recording';
      this.timeslice = timeslice;
    }
    emit(text: string) {
      this.ondataavailable?.({ data: new Blob([text]) });
    }
    stop() {
      this.state = 'inactive';
      this.emit(`data@${now}`);
      queueMicrotask(() => this.onstop?.());
    }
  }
  const deps: RecorderDeps = {
    MediaRecorder: FakeRecorder as unknown as typeof MediaRecorder,
    createAnalyser: () => ({
      read: (f) => f.fill(level),
      close: () => {},
    }),
    now: () => now,
    setInterval: (fn) => {
      tick = fn;
      return 1;
    },
    clearInterval: () => {},
  };
  const events: RecorderEvent[] = [];
  const rec = startLiveRecorder({} as MediaStream, MIME, (e) => events.push(e), deps);
  /** Advances the clock in poll steps; `loud(t)` says whether the mic is loud at time t. */
  const run = (toMs: number, loud: (t: number) => boolean) => {
    while (now < toMs) {
      now += LEVEL_POLL_MS;
      level = loud(now) ? 0.2 : 0;
      tick();
    }
  };
  const pieces = () =>
    events.filter((e) => e.kind === 'piece') as Extract<RecorderEvent, { kind: 'piece' }>[];
  return { rec, run, events, recorders, pieces, setNow: (v: number) => (now = v) };
}

describe('pickMimeType', () => {
  test('prefers webm/opus, then webm, then mp4 (Safari), else null', () => {
    expect(pickMimeType(() => true)).toBe('audio/webm;codecs=opus');
    expect(pickMimeType((m) => m === 'audio/mp4')).toBe('audio/mp4');
    expect(pickMimeType(() => false)).toBeNull();
  });
});

describe('live recorder', () => {
  test('starts one continuous recorder with a timeslice and one piece recorder without', () => {
    const h = harness();
    expect(h.recorders.map((r) => r.timeslice)).toEqual([PART_TIMESLICE_MS, undefined]);
  });

  test('cuts a piece at the first pause after the minimum length', async () => {
    const h = harness();
    const pauseAt = MIN_CUT_MS + 2_000;
    h.run(pauseAt + MIN_SILENCE_MS + LEVEL_POLL_MS, (t) => t < pauseAt);
    await Promise.resolve();
    expect(h.pieces()).toHaveLength(1);
    expect(h.pieces()[0]).toMatchObject({ seq: 0, startMs: 0 });
    expect(h.recorders).toHaveLength(3);
    await h.rec.stop();
    const next = h.pieces()[1];
    expect(next.startMs).toBeGreaterThanOrEqual(pauseAt + MIN_SILENCE_MS);
    expect(next.startMs).toBeLessThan(FORCED_CUT_MS - OVERLAP_MS);
  });

  test('a forced cut at 60 s starts the next piece 1 s earlier', async () => {
    const h = harness();
    h.run(FORCED_CUT_MS, () => true);
    await Promise.resolve();
    expect(h.recorders).toHaveLength(3);
    h.run(FORCED_CUT_MS + 3_000, () => true);
    await h.rec.stop();
    const [first, second] = h.pieces();
    expect(first).toMatchObject({ seq: 0, startMs: 0 });
    expect(second.seq).toBe(1);
    expect(second.startMs).toBe(FORCED_CUT_MS - OVERLAP_MS);
  });

  test('continuous parts get increasing seq and stop reports counts', async () => {
    const h = harness();
    h.run(1_000, () => true);
    h.recorders[0].emit('a');
    h.recorders[0].emit('b');
    await h.rec.stop();
    const parts = h.events.filter((e) => e.kind === 'part');
    expect(parts.map((p) => (p as { seq: number }).seq)).toEqual([0, 1, 2]);
    const stopped = h.events.at(-1);
    expect(stopped).toMatchObject({ kind: 'stopped', reason: 'user', pieces: 1, parts: 3 });
  });

  test('stop is idempotent and emits stopped once, after the last piece', async () => {
    const h = harness();
    h.run(500, () => true);
    await Promise.all([h.rec.stop(), h.rec.stop()]);
    expect(h.events.filter((e) => e.kind === 'stopped')).toHaveLength(1);
    expect(h.events.at(-1)?.kind).toBe('stopped');
    expect(h.events.findIndex((e) => e.kind === 'piece')).toBeLessThan(h.events.length - 1);
  });

  test('stops by itself at the maximum duration', async () => {
    const h = harness();
    h.setNow(MAX_RECORDING_MS - LEVEL_POLL_MS);
    h.run(MAX_RECORDING_MS, () => true);
    await new Promise((r) => setTimeout(r, 0));
    expect(h.events.at(-1)).toMatchObject({ kind: 'stopped', reason: 'max-duration' });
  });

  test('emits levels from the analyser', () => {
    const h = harness();
    h.run(300, () => true);
    const levels = h.events.filter((e) => e.kind === 'level') as Array<{ rms: number }>;
    expect(levels.length).toBe(3);
    expect(levels[0].rms).toBeCloseTo(0.2, 4);
  });
});
