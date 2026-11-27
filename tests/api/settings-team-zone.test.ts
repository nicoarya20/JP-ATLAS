/**
 * QC-09: `GET/PUT /api/settings/team-time-zone`. Admin and super-admin read and write it; the
 * saved zone is stored, applied to METRICS.TIME_ZONE at once, audited, and refused while
 * impersonating. Anything but WIB/WITA/WIT is refused with a message naming the three. The
 * denial of every other role is swept in settings-guard.test.ts.
 */
import { afterAll, afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import Elysia from 'elysia';
import { settingsOpsApi } from '../../server/api/settings-ops';
import { apiErrorPlugin } from '../../server/api-error';
import * as auditMod from '../../server/audit';
import { db } from '../../server/db';
import { appSetting } from '../../server/db/schema';
import { METRICS } from '../../server/metrics/config';
import { setTeamTimeZone } from '../../server/metrics/team-zone';
import { ROLES } from '../../server/permissions';
import {
  invalidateSettingsCache,
  SINGLETON_ID,
  upsertSettingsRow,
} from '../../server/settings.core';
import {
  fallbackTeamTimeZone,
  normalizeTeamTimeZone,
  parseTeamTimeZone,
  primeTeamTimeZone,
} from '../../server/settings-team-zone';
import { installAuthSpies } from '../support/auth';

const app = new Elysia({ prefix: '/api' }).use(apiErrorPlugin()).use(settingsOpsApi);
const authSpies = installAuthSpies();
const ADMIN = { id: 'u-tz-admin', email: 'tz-admin@example.test', role: ROLES.ADMIN }; // test-only
const SUPER = { id: 'u-tz-super', email: 'tz-super@example.test', role: ROLES.SUPER_ADMIN }; // test-only

const send = (method: 'GET' | 'PUT', body?: unknown) =>
  app.handle(
    new Request('http://localhost/api/settings/team-time-zone', {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );

async function clearRow() {
  await db.delete(appSetting).where(eq(appSetting.id, SINGLETON_ID));
  invalidateSettingsCache();
}

let auditSpy: ReturnType<typeof spyOn<typeof auditMod, 'audit'>>;
beforeEach(async () => {
  await clearRow();
  authSpies.as(ADMIN);
  auditSpy = spyOn(auditMod, 'audit').mockImplementation(async () => {});
});
afterEach(() => {
  auditSpy.mockRestore();
  setTeamTimeZone(null);
});
afterAll(clearRow);

describe('reading', () => {
  test('nothing stored → bawaan WIB, the three options listed', async () => {
    const res = await send('GET');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      stored: null,
      fallback: 'Asia/Jakarta',
      effective: 'Asia/Jakarta',
      options: ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'],
    });
  });

  test('a stored value outside the three reads as "not chosen"', async () => {
    await upsertSettingsRow({ teamTimeZone: 'Asia/Singapore' });
    expect((await (await send('GET')).json()).stored).toBeNull();
    expect(parseTeamTimeZone({ teamTimeZone: 'garbage' })).toBeNull();
    expect(parseTeamTimeZone({ teamTimeZone: 'Asia/Makassar' })).toBe('Asia/Makassar');
  });
});

describe('writing', () => {
  test('admin picks WITA: stored, METRICS.TIME_ZONE follows at once, audited', async () => {
    const res = await send('PUT', { zone: 'Asia/Makassar' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ stored: 'Asia/Makassar', effective: 'Asia/Makassar' });
    expect(METRICS.TIME_ZONE).toBe('Asia/Makassar');
    const [row] = await db.select().from(appSetting).where(eq(appSetting.id, SINGLETON_ID));
    expect(row?.teamTimeZone).toBe('Asia/Makassar');
    expect(auditSpy).toHaveBeenCalledTimes(1);
    expect(auditSpy.mock.calls[0]?.[0]).toMatchObject({
      action: 'settings.team_time_zone.update',
      targetId: 'team-time-zone',
      summary: 'Zona waktu tim diubah ke WITA (Asia/Makassar)',
    });
  });

  test('super-admin may write too; null puts it back to bawaan', async () => {
    authSpies.as(SUPER);
    await send('PUT', { zone: 'Asia/Jayapura' });
    expect(METRICS.TIME_ZONE).toBe('Asia/Jayapura');
    const res = await send('PUT', { zone: null });
    expect(await res.json()).toMatchObject({ stored: null, effective: 'Asia/Jakarta' });
    expect(METRICS.TIME_ZONE).toBe('Asia/Jakarta');
  });

  test.each(['Asia/Singapore', 'Mars/Base', 'WITA', ''])(
    'zone %p is refused with 422 and nothing is stored',
    async (zone) => {
      const res = await send('PUT', { zone });
      expect(res.status).toBe(422);
      const body = await res.json();
      expect(body.code).toBe('VALIDATION');
      expect(body.error).toContain('Asia/Makassar');
      const [row] = await db.select().from(appSetting).where(eq(appSetting.id, SINGLETON_ID));
      expect(row?.teamTimeZone ?? null).toBeNull();
      expect(auditSpy).not.toHaveBeenCalled();
    },
  );

  test('refused while impersonating, and the zone is unchanged', async () => {
    authSpies.as(SUPER, { impersonatedBy: 'u-driver' });
    const res = await send('PUT', { zone: 'Asia/Makassar' });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('IMPERSONATING');
    expect(METRICS.TIME_ZONE).toBe('Asia/Jakarta');
  });

  test('a member gets the JSON 403, not a redirect', async () => {
    authSpies.as({ id: 'u-tz-member', role: ROLES.MEMBER });
    const res = await send('PUT', { zone: 'Asia/Makassar' });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('FORBIDDEN');
  });
});

describe('module rules', () => {
  test('normalizeTeamTimeZone keeps the three zones and null, refuses the rest', () => {
    expect(normalizeTeamTimeZone(null)).toBeNull();
    expect(normalizeTeamTimeZone('Asia/Jayapura')).toBe('Asia/Jayapura');
    expect(() => normalizeTeamTimeZone('Asia/Tokyo')).toThrow(/tidak tersedia/);
  });

  test('fallback is a valid APP_TIME_ZONE, else WIB', () => {
    expect(fallbackTeamTimeZone({ APP_TIME_ZONE: 'Asia/Makassar' })).toBe('Asia/Makassar');
    expect(fallbackTeamTimeZone({ APP_TIME_ZONE: 'Mars/Base' })).toBe('Asia/Jakarta');
    expect(fallbackTeamTimeZone({})).toBe('Asia/Jakarta');
  });

  test('prime loads the stored zone into the slot (boot path)', async () => {
    await upsertSettingsRow({ teamTimeZone: 'Asia/Makassar' });
    expect(await primeTeamTimeZone()).toBe('Asia/Makassar');
    expect(METRICS.TIME_ZONE).toBe('Asia/Makassar');
  });
});
