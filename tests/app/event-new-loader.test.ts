/** /app/events/new loader (G-08): the reminders a new event starts with are the team default Admin set. */
import { afterAll, afterEach, describe, expect, test } from 'bun:test';
import { loader } from '../../app/routes/app/event-new';
import { upsertSettingsRow } from '../../server/settings.core';
import { upsertNotificationDefaults } from '../../server/settings-notification-defaults';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createUserFactory } from '../support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const users = createUserFactory(cleaner, { tag: 'evnewld' });
afterEach(async () => {
  await upsertSettingsRow({ notificationDefaults: null });
  await cleaner.flushTest();
});
afterAll(() => cleaner.flushAll());

const SESSION = 'better-auth.session_token=test'; // test-only
const runLoader = () =>
  loader({
    request: new Request('http://localhost/app/events/new', { headers: { cookie: SESSION } }),
  } as Parameters<typeof loader>[0]);

describe('event-new loader', () => {
  test('nothing set by Admin: the built-in day-before and half-hour reminders', async () => {
    auth.as(await users.user({ role: 'member' }));
    expect((await runLoader()).reminders).toEqual([1440, 30]);
  });

  test('the team default Admin saved is what the form starts with', async () => {
    auth.as(await users.user({ role: 'member' }));
    await upsertNotificationDefaults({
      news: true,
      eventReminder: true,
      eventReminderMinutes: [60, 2880],
    });
    expect((await runLoader()).reminders).toEqual([2880, 60]);
  });
});
