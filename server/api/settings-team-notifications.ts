/**
 * Team notification defaults (M09, P9 A8): GET/PUT `/api/settings/team-notifications`. Admin and
 * super-admin may read and write them, like the team time zone: they are organisation facts, not
 * technical switches. Nested in settingsOpsApi, so these inherit the `/settings` prefix. Writing is
 * refused while impersonating (AD-03 boundary 4): it changes what everybody receives.
 *
 * The two switches are defaults only — a person's own choice in Pengaturan › Pemberitahuan wins —
 * and the reminder list pre-fills new events only; existing events keep their reminders.
 */
import { Elysia, t } from 'elysia';
import { AUDIT_ACTIONS, audit } from '../audit';
import { EVENT_REMINDERS_MAX } from '../event/events.dto';
import { requireAnyRole } from '../guard';
import { ROLES } from '../permissions';
import { fail } from '../pm/respond';
import {
  getNotificationDefaults,
  type NotificationDefaults,
  normalizeNotificationDefaults,
  upsertNotificationDefaults,
} from '../settings-notification-defaults';
import { TEAM_REMINDER_CHOICES_MIN } from '../settings-notification-defaults.choices';

const ADMINS = [ROLES.ADMIN, ROLES.SUPER_ADMIN];

/**
 * Minutes stay plain integers here on purpose: an offset outside the offered list reaches
 * `normalizeNotificationDefaults` and is refused with an Indonesian message, not a bare 422.
 */
const TeamNotificationsBody = t.Object({
  news: t.Boolean(),
  eventReminder: t.Boolean(),
  eventReminderMinutes: t.Array(t.Integer(), { maxItems: EVENT_REMINDERS_MAX }),
});

const onOff = (on: boolean) => (on ? 'nyala' : 'mati');

/** "Bawaan tim: kabar terbaru nyala, pengingat acara mati, pengingat 1440/30 menit". */
function summaryOf(d: NotificationDefaults): string {
  const minutes = d.eventReminderMinutes.length
    ? `${d.eventReminderMinutes.join('/')} menit`
    : 'tanpa pengingat';
  return `Bawaan pemberitahuan tim: kabar terbaru ${onOff(d.news)}, pengingat acara ${onOff(d.eventReminder)}, pengingat acara baru ${minutes}`;
}

const withChoices = (d: NotificationDefaults) => ({ ...d, choices: TEAM_REMINDER_CHOICES_MIN });

export const settingsTeamNotificationsApi = new Elysia()
  .get('/team-notifications', async ({ request }) => {
    await requireAnyRole(request, ADMINS);
    return withChoices(await getNotificationDefaults());
  })
  .put(
    '/team-notifications',
    async ({ request, body, status }) => {
      const actor = await requireAnyRole(request, ADMINS);
      if (actor.impersonatedBy) return fail(status, 'IMPERSONATING');
      try {
        normalizeNotificationDefaults(body);
      } catch (err) {
        // Refused: an offset outside the offered list, or more than one event can carry.
        return fail(status, 'VALIDATION', { error: (err as Error).message });
      }
      const saved = await upsertNotificationDefaults(body);
      void audit({
        actor: actor.user,
        headers: request.headers,
        action: AUDIT_ACTIONS.SETTINGS_TEAM_NOTIFICATIONS_UPDATE,
        targetType: 'settings',
        targetId: 'team-notifications',
        summary: summaryOf(saved),
        meta: saved,
      });
      return withChoices(saved);
    },
    { body: TeamNotificationsBody },
  );
