import { describe, expect, test } from 'bun:test';
import { createActiveClock } from '../../app/lib/live-recording/active-clock';

describe('active clock', () => {
  test('counts time from creation', () => {
    let now = 500;
    const clock = createActiveClock(() => now);
    now = 1_700;
    expect(clock.elapsed()).toBe(1_200);
    expect(clock.paused).toBe(false);
  });

  test('freezes while paused and continues after resume', () => {
    let now = 0;
    const clock = createActiveClock(() => now);
    now = 1_000;
    clock.pause();
    now = 9_000;
    expect(clock.paused).toBe(true);
    expect(clock.elapsed()).toBe(1_000);
    clock.resume();
    now = 9_500;
    expect(clock.elapsed()).toBe(1_500);
  });

  test('accumulates several pauses and ignores repeated calls', () => {
    let now = 0;
    const clock = createActiveClock(() => now);
    now = 100;
    clock.pause();
    now = 200;
    clock.pause();
    now = 300;
    clock.resume();
    clock.resume();
    now = 400;
    clock.pause();
    now = 1_000;
    clock.resume();
    now = 1_100;
    expect(clock.elapsed()).toBe(100 + 100 + 100);
  });
});
