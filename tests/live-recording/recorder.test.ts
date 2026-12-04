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
  let cleared = 0;
  const recorders: FakeRecorder[] = [];
  class FakeRecorder {
    state: 'inactive' | 'recording' | 'paused' = 'inactive';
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
    pause() {
      this.state = 'paused';
    }
    resume() {
      this.state = 'recording';
    }
    requested = 0;
    requestData() {
      this.requested++;
      this.emit('flushed');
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
    clearInterval: () => {
      cleared++;
    },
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
  return {
    rec,
    run,
    get cleared() {
      return cleared;
    },
    events,
    recorders,
    pieces,
    setNow: (v: number) => (now = v),
  };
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

  describe('pause and resume', () => {
    test('pause closes the open pieces, pauses the part recorder and stops polling', async () => {
      const h = harness();
      h.run(2_000, () => true);
      h.rec.pause();
      await Promise.resolve();
      expect(h.rec.isPaused()).toBe(true);
      expect(h.pieces()).toHaveLength(1);
      expect(h.pieces()[0]).toMatchObject({ seq: 0, startMs: 0 });
      expect(h.recorders[0].state).toBe('paused');
      // The buffered audio of the continuous recorder is flushed before it pauses.
      expect(h.recorders[0].requested).toBe(1);
      expect(h.recorders[1].state).toBe('inactive');
      expect(h.cleared).toBe(1);
    });

    test('resume starts a new piece and continues the part recorder', async () => {
      const h = harness();
      h.run(2_000, () => true);
      h.rec.pause();
      h.setNow(10_000);
      h.rec.resume();
      expect(h.rec.isPaused()).toBe(false);
      expect(h.recorders).toHaveLength(3);
      expect(h.recorders[0].state).toBe('recording');
      expect(h.recorders[2].state).toBe('recording');
      await h.rec.stop();
      expect(h.pieces().map((p) => p.seq)).toEqual([0, 1]);
    });

    test('startMs and durationMs exclude paused time', async () => {
      const h = harness();
      h.run(2_000, () => true);
      h.rec.pause();
      h.setNow(62_000);
      expect(h.rec.activeMs()).toBe(2_000);
      h.rec.resume();
      h.run(63_000, () => true);
      expect(h.rec.activeMs()).toBe(3_000);
      await h.rec.stop();
      expect(h.pieces()[1].startMs).toBe(2_000);
      expect(h.events.at(-1)).toMatchObject({ kind: 'stopped', durationMs: 3_000 });
    });

    test('the maximum duration counts recording time only', async () => {
      const h = harness();
      h.setNow(MAX_RECORDING_MS - 2 * LEVEL_POLL_MS);
      h.rec.pause();
      h.setNow(MAX_RECORDING_MS * 2);
      h.rec.resume();
      h.run(MAX_RECORDING_MS * 2 + LEVEL_POLL_MS, () => true);
      await Promise.resolve();
      expect(h.events.some((e) => e.kind === 'stopped')).toBe(false);
      h.run(MAX_RECORDING_MS * 2 + 3 * LEVEL_POLL_MS, () => true);
      await new Promise((r) => setTimeout(r, 0));
      expect(h.events.at(-1)).toMatchObject({ kind: 'stopped', reason: 'max-duration' });
    });

    test('stop while paused emits stopped once with the pieces and parts', async () => {
      const h = harness();
      h.run(1_000, () => true);
      h.rec.pause();
      await Promise.all([h.rec.stop(), h.rec.stop()]);
      const stopped = h.events.filter((e) => e.kind === 'stopped');
      expect(stopped).toHaveLength(1);
      expect(stopped[0]).toMatchObject({ reason: 'user', durationMs: 1_000, pieces: 1, parts: 2 });
      expect(h.recorders[0].state).toBe('inactive');
    });

    test('pause twice and resume while running are no-ops', () => {
      const h = harness();
      h.rec.resume();
      expect(h.recorders).toHaveLength(2);
      h.rec.pause();
      h.rec.pause();
      expect(h.cleared).toBe(1);
    });
  });
});
