import { describe, expect, test } from 'bun:test';
import {
  computeRms,
  createSilenceCutter,
  FORCED_CUT_MS,
  MIN_CUT_MS,
  MIN_SILENCE_MS,
  needsPreroll,
  OVERLAP_MS,
  SILENCE_RMS_THRESHOLD,
} from '../../app/lib/live-recording/silence-cutter';

const LOUD = 0.2;
const QUIET = SILENCE_RMS_THRESHOLD / 2;

describe('computeRms', () => {
  test('is 0 for an empty or silent frame', () => {
    expect(computeRms(new Float32Array(0))).toBe(0);
    expect(computeRms(new Float32Array(64))).toBe(0);
  });
  test('is the amplitude of a constant frame and of a square wave', () => {
    expect(computeRms(new Float32Array(32).fill(0.5))).toBeCloseTo(0.5, 5);
    expect(computeRms(Float32Array.from([0.4, -0.4, 0.4, -0.4]))).toBeCloseTo(0.4, 5);
  });
});

describe('createSilenceCutter', () => {
  test('never cuts on silence before the minimum length', () => {
    const c = createSilenceCutter();
    for (let t = 0; t < MIN_CUT_MS; t += 100) expect(c.feed(t, QUIET)).toEqual({ cut: false });
  });

  test('cuts at the first silence once the minimum length is reached and the pause is long enough', () => {
    const c = createSilenceCutter();
    expect(c.feed(MIN_CUT_MS, LOUD)).toEqual({ cut: false });
    expect(c.feed(MIN_CUT_MS + 100, QUIET)).toEqual({ cut: false });
    expect(c.feed(MIN_CUT_MS + 100 + MIN_SILENCE_MS - 1, QUIET)).toEqual({ cut: false });
    expect(c.feed(MIN_CUT_MS + 100 + MIN_SILENCE_MS, QUIET)).toEqual({ cut: true, forced: false });
  });

  test('a pause that began before the minimum length counts', () => {
    const c = createSilenceCutter();
    c.feed(MIN_CUT_MS - MIN_SILENCE_MS, QUIET);
    expect(c.feed(MIN_CUT_MS, QUIET)).toEqual({ cut: true, forced: false });
  });

  test('speech resets the pause', () => {
    const c = createSilenceCutter();
    c.feed(25_000, QUIET);
    c.feed(25_300, LOUD);
    expect(c.feed(25_000 + MIN_SILENCE_MS, QUIET)).toEqual({ cut: false });
  });

  test('a pause at 50 s still cuts, and the cut is not forced', () => {
    const c = createSilenceCutter();
    expect(c.feed(50_000 - 100, LOUD)).toEqual({ cut: false });
    c.feed(50_000, QUIET);
    expect(c.feed(50_000 + MIN_SILENCE_MS, QUIET)).toEqual({ cut: true, forced: false });
  });

  test('speech all the way gives only the forced cut at 60 s', () => {
    const c = createSilenceCutter();
    expect(c.feed(FORCED_CUT_MS - 1, LOUD)).toEqual({ cut: false });
    expect(c.feed(FORCED_CUT_MS, LOUD)).toEqual({ cut: true, forced: true });
  });

  test('reset forgets a running pause', () => {
    const c = createSilenceCutter();
    c.feed(21_000, QUIET);
    c.reset();
    expect(c.feed(21_000 + MIN_SILENCE_MS, QUIET)).toEqual({ cut: false });
  });
});

describe('overlap', () => {
  test('the next piece must already run OVERLAP_MS before the forced cut', () => {
    expect(needsPreroll(FORCED_CUT_MS - OVERLAP_MS - 1)).toBe(false);
    expect(needsPreroll(FORCED_CUT_MS - OVERLAP_MS)).toBe(true);
  });
});
