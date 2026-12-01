import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  BREAKER_BASE_COOLDOWN_MS,
  BREAKER_MAX_COOLDOWN_MS,
  breakerAllow,
  breakerReport,
  breakerView,
  clearBreaker,
  resetBreakers,
  setBreakerClock,
} from '../../server/ai/ai.breaker';

let now = 1_000_000;
const fail = (id: string, kind: 'network' | 'timeout' | 'auth' = 'network') =>
  breakerReport(id, { ok: false, kind });

beforeEach(() => {
  now = 1_000_000;
  setBreakerClock(() => now);
  resetBreakers();
});
afterEach(() => {
  setBreakerClock();
  resetBreakers();
});

describe('breaker', () => {
  it('never breaks env settings (null slot)', () => {
    for (let i = 0; i < 5; i++) breakerReport(null, { ok: false, kind: 'network' });
    expect(breakerAllow(null)).toBe(true);
  });

  it('stays closed below three consecutive failures and a success resets the count', () => {
    fail('a');
    fail('a');
    expect(breakerAllow('a')).toBe(true);
    breakerReport('a', { ok: true });
    fail('a');
    fail('a');
    expect(breakerView('a')).toMatchObject({ state: 'closed', failures: 2 });
  });

  it('opens after three failures and half-opens after 30 s with exactly one probe', () => {
    for (let i = 0; i < 3; i++) fail('a', 'timeout');
    expect(breakerView('a').state).toBe('open');
    expect(breakerAllow('a')).toBe(false);
    now += BREAKER_BASE_COOLDOWN_MS - 1;
    expect(breakerAllow('a')).toBe(false);
    now += 1;
    expect(breakerView('a').state).toBe('half_open');
    expect(breakerAllow('a')).toBe(true);
    expect(breakerAllow('a')).toBe(false); // the probe is in flight
    breakerReport('a', { ok: true });
    expect(breakerView('a')).toMatchObject({ state: 'closed', failures: 0, openUntil: null });
    expect(breakerAllow('a')).toBe(true);
  });

  it('doubles the cooldown 30 -> 60 -> 120 -> 240 -> 300 s on failed probes', () => {
    for (let i = 0; i < 3; i++) fail('a');
    const seen: number[] = [];
    for (let i = 0; i < 5; i++) {
      const until = Date.parse(breakerView('a').openUntil as string);
      seen.push(until - now);
      now = until;
      expect(breakerAllow('a')).toBe(true);
      fail('a');
    }
    expect(seen).toEqual([30_000, 60_000, 120_000, 240_000, BREAKER_MAX_COOLDOWN_MS]);
    expect(Date.parse(breakerView('a').openUntil as string) - now).toBe(BREAKER_MAX_COOLDOWN_MS);
  });

  it('marks hard failures red until cleared, regardless of the clock', () => {
    fail('a', 'auth');
    expect(breakerView('a').hard).toBe('auth');
    now += 10 * BREAKER_MAX_COOLDOWN_MS;
    expect(breakerAllow('a')).toBe(false);
    breakerReport('a', { ok: true });
    expect(breakerAllow('a')).toBe(false);
    clearBreaker('a');
    expect(breakerAllow('a')).toBe(true);
    expect(breakerView('a')).toEqual({ state: 'closed', failures: 0, openUntil: null, hard: null });
  });

  it('keeps slots independent', () => {
    for (let i = 0; i < 3; i++) fail('a');
    expect(breakerAllow('b')).toBe(true);
  });
});
