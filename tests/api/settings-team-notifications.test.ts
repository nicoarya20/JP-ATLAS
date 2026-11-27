/**
 * M09 / P9 G-07: `GET/PUT /api/settings/team-notifications`. Admin and super-admin read and write
 * the team's notification defaults; a save is stored, audited, and refused while impersonating or
 * with an offset outside the offered list. The denial of every other role is swept in
 * settings-guard.test.ts.
 */
import { afterAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import Elysia from 'elysia';
import { settingsOpsApi } from '../../server/api/settings-ops';
import { apiErrorPlugin } from '../../server/api-error';
import * as auditMod from '../../server/audit';
import { db } from '../../server/db';
import { appSetting } from '../../server/db/schema';
import { ROLES } from '../../server/permissions';
import { invalidateSettingsCache, SINGLETON_ID } from '../../server/settings.core';
import { TEAM_REMINDER_CHOICES_MIN } from '../../server/settings-notification-defaults.choices';
import { installAuthSpies } from '../support/auth';

const app = new Elysia({ prefix: '/api' }).use(apiErrorPlugin()).use(settingsOpsApi);
const authSpies = installAuthSpies();
const ADMIN = { id: 'u-tn-admin', email: 'tn-admin@example.test', role: ROLES.ADMIN }; // test-only
const SUPER = { id: 'u-tn-super', email: 'tn-super@example.test', role: ROLES.SUPER_ADMIN }; // test-only

const send = (method: 'GET' | 'PUT', body?: unknown) =>
  app.handle(
    new Request('http://localhost/api/settings/team-notifications', {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );

async function clearRow() {
  await db.delete(appSetting).where(eq(appSetting.id, SINGLETON_ID));
  invalidateSettingsCache();
}

const storedDefaults = async () =>
  (await db.select().from(appSetting).where(eq(appSetting.id, SINGLETON_ID)))[0]
    ?.notificationDefaults ?? null;

let auditSpy: ReturnType<typeof spyOn<typeof auditMod, 'audit'>>;
beforeEach(async () => {
  await clearRow();
  authSpies.as(ADMIN);
  auditSpy?.mockRestore();
  auditSpy = spyOn(auditMod, 'audit').mockImplementation(async () => {});
});
afterAll(async () => {
  auditSpy?.mockRestore();
  await clearRow();
});

describe('reading', () => {
  test('nothing stored → both switches on, reminders 1440 and 30, the choices listed', async () => {
    const res = await send('GET');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      news: true,
      eventReminder: true,
      eventReminderMinutes: [1440, 30],
      choices: [...TEAM_REMINDER_CHOICES_MIN],
    });
  });
});

describe('writing', () => {
  test('admin saves: stored sorted, read back, audited under the Admin settings action', async () => {
    const res = await send('PUT', {
      news: false,
      eventReminder: true,
      eventReminderMinutes: [60, 2880],
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      news: false,
      eventReminder: true,
      eventReminderMinutes: [2880, 60],
    });
    expect(await storedDefaults()).toEqual({
      news: false,
      eventReminder: true,
      eventReminderMinutes: [2880, 60],
    });
    expect((await (await send('GET')).json()).eventReminderMinutes).toEqual([2880, 60]);
    expect(auditSpy).toHaveBeenCalledTimes(1);
    expect(auditSpy.mock.calls[0]?.[0]).toMatchObject({
      action: 'settings.team_notifications.update',
      targetType: 'settings',
      targetId: 'team-notifications',
      summary:
        'Bawaan pemberitahuan tim: kabar terbaru mati, pengingat acara nyala, pengingat acara baru 2880/60 menit',
    });
  });

  test('super-admin may write too, including an empty reminder list', async () => {
    authSpies.as(SUPER);
    const res = await send('PUT', { news: true, eventReminder: false, eventReminderMinutes: [] });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ eventReminder: false, eventReminderMinutes: [] });
    expect(auditSpy.mock.calls[0]?.[0]?.summary).toContain('tanpa pengingat');
  });

  test.each([[[45]], [[0]], [[-30]], [[20_000]]])(
    'offsets %p are refused with 422 naming the list, nothing stored',
    async (minutes) => {
      const res = await send('PUT', {
        news: true,
        eventReminder: true,
        eventReminderMinutes: minutes,
      });
      expect(res.status).toBe(422);
      const body = await res.json();
      expect(body.code).toBe('VALIDATION');
      expect(body.error).toContain('Pengingat acara bawaan');
      expect(await storedDefaults()).toBeNull();
      expect(auditSpy).not.toHaveBeenCalled();
    },
  );

  test('refused while impersonating, nothing stored', async () => {
    authSpies.as(SUPER, { impersonatedBy: 'u-driver' });
    const res = await send('PUT', { news: false, eventReminder: true, eventReminderMinutes: [] });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('IMPERSONATING');
    expect(await storedDefaults()).toBeNull();
  });

  test('a member gets the JSON 403', async () => {
    authSpies.as({ id: 'u-tn-member', role: ROLES.MEMBER });
    const res = await send('GET');
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('FORBIDDEN');
  });
});
