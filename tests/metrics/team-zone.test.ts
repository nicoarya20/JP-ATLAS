/** QC-09: METRICS.TIME_ZONE is a live read of the team-zone slot; "today" follows the chosen zone. */
import { afterEach, describe, expect, it } from 'bun:test';
import { METRICS } from '../../server/metrics/config';
import { isoDateIn } from '../../server/metrics/dates';
import {
  currentTeamTimeZone,
  DEFAULT_TIME_ZONE,
  isTeamTimeZone,
  setTeamTimeZone,
  TEAM_TIME_ZONES,
  teamTimeZoneOverride,
} from '../../server/metrics/team-zone';
import { resolveMetrics } from '../../server/pm/metrics-env';

// The slot is process-wide: every test leaves it empty for the files that run after this one.
afterEach(() => setTeamTimeZone(null));

describe('team zone slot', () => {
  it('defaults to WIB while nothing is primed', () => {
    expect(teamTimeZoneOverride()).toBeNull();
    expect(DEFAULT_TIME_ZONE).toBe('Asia/Jakarta');
    expect(METRICS.TIME_ZONE).toBe('Asia/Jakarta');
  });

  it('METRICS.TIME_ZONE follows the slot without METRICS changing shape', () => {
    setTeamTimeZone('Asia/Makassar');
    expect(METRICS.TIME_ZONE).toBe('Asia/Makassar');
    setTeamTimeZone('Asia/Jayapura');
    expect(METRICS.TIME_ZONE).toBe('Asia/Jayapura');
    expect(Object.isFrozen(METRICS)).toBe(true);
    expect({ ...METRICS }.TIME_ZONE).toBe('Asia/Jayapura');
  });

  it('an unknown zone clears the slot instead of breaking every date', () => {
    setTeamTimeZone('Asia/Makassar');
    setTeamTimeZone('Mars/Base');
    expect(teamTimeZoneOverride()).toBeNull();
    expect(currentTeamTimeZone()).toBe(DEFAULT_TIME_ZONE);
  });

  it('a frozen METRICS refuses a direct write of the zone', () => {
    expect(() => {
      (METRICS as { TIME_ZONE: string }).TIME_ZONE = 'Asia/Makassar';
    }).toThrow();
    expect(METRICS.TIME_ZONE).toBe(DEFAULT_TIME_ZONE);
  });

  it('only WIB, WITA and WIT are team zones', () => {
    expect([...TEAM_TIME_ZONES]).toEqual(['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura']);
    expect(isTeamTimeZone('Asia/Singapore')).toBe(false);
    expect(isTeamTimeZone(null)).toBe(false);
  });
});

describe('"today" turns over at midnight of the chosen zone', () => {
  // 16:30 UTC = 23:30 WIB (27 Nov) = 00:30 WITA (28 Nov) = 01:30 WIT (28 Nov).
  const at = new Date('2026-11-27T16:30:00Z');

  it.each([
    ['Asia/Jakarta', '2026-11-27'],
    ['Asia/Makassar', '2026-11-28'],
    ['Asia/Jayapura', '2026-11-28'],
  ] as const)('%s → %s', (zone, day) => {
    setTeamTimeZone(zone);
    expect(isoDateIn(at, METRICS.TIME_ZONE)).toBe(day);
  });

  it('one minute before WITA midnight it is still the 27th there', () => {
    setTeamTimeZone('Asia/Makassar');
    expect(isoDateIn(new Date('2026-11-27T15:59:00Z'), METRICS.TIME_ZONE)).toBe('2026-11-27');
    expect(isoDateIn(new Date('2026-11-27T16:00:00Z'), METRICS.TIME_ZONE)).toBe('2026-11-28');
  });
});

describe('getMetrics/resolveMetrics TIME_ZONE', () => {
  it('APP_TIME_ZONE applies only while the slot is empty, and stays live afterwards', () => {
    const m = resolveMetrics({ APP_TIME_ZONE: 'Asia/Jayapura' });
    expect(m.TIME_ZONE).toBe('Asia/Jayapura');
    setTeamTimeZone('Asia/Makassar');
    expect(m.TIME_ZONE).toBe('Asia/Makassar'); // the Admin setting wins, no restart needed
  });

  it('without env or slot it is WIB', () => {
    expect(resolveMetrics({}).TIME_ZONE).toBe(DEFAULT_TIME_ZONE);
  });
});
