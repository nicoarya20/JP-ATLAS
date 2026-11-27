/**
 * Organisation-wide notification defaults stored as JSON on the settings row (P13 RD-01, M09).
 * Two switches matching the preference categories a user may silence (`news`, `event_reminder` —
 * `action` is never switchable, see `notification/notification.catalog.ts`) plus the reminder
 * offsets a new event starts with. NULL = both categories on and reminders a day and half an hour
 * before, i.e. the behaviour before Admin could set anything, so an untouched row changes nothing.
 *
 * The switches are defaults only (owner decision 28 Nov 2026): they apply to whoever has not
 * chosen for themselves, and a person's own choice in `notification_pref` always wins. That join
 * lives in `notification.recipients.ts` and `profile/notification-prefs.service.ts`.
 */
import { EVENT_REMINDERS_MAX } from './event/events.dto';
import type { NotificationPrefCategory } from './pm/enums';
import { readSettingsRow, type SettingsRow, upsertSettingsRow } from './settings.core';
import {
  BUILT_IN_REMINDERS_MIN,
  sortReminders,
  TEAM_REMINDER_CHOICES_MIN,
} from './settings-notification-defaults.choices';

export type NotificationDefaults = {
  /** Default of the `news` preference category for people without their own choice. */
  news: boolean;
  /** Default of the `event_reminder` preference category for people without their own choice. */
  eventReminder: boolean;
  /** Minutes before the start a new event's reminders are pre-filled with; new events only. */
  eventReminderMinutes: number[];
};

export const NOTIFICATION_DEFAULTS: NotificationDefaults = {
  news: true,
  eventReminder: true,
  eventReminderMinutes: [...BUILT_IN_REMINDERS_MIN],
};

const isChoice = (minutes: unknown): minutes is number =>
  typeof minutes === 'number' && TEAM_REMINDER_CHOICES_MIN.includes(minutes);

/** A stored list is usable when every entry is still offered and it fits one event. */
function readMinutes(raw: Record<string, unknown>): number[] | null {
  const list = raw.eventReminderMinutes;
  if (Array.isArray(list) && list.length <= EVENT_REMINDERS_MAX && list.every(isChoice))
    return sortReminders(list);
  // Rows written before M09 held one number under `defaultEventReminderMinutes`.
  const legacy = raw.defaultEventReminderMinutes;
  return isChoice(legacy) ? [legacy] : null;
}

/**
 * Read the stored defaults, field by field over the built-ins: a row written before a field
 * existed keeps working, and one unreadable field does not discard the other two.
 */
export function parseNotificationDefaults(row: SettingsRow | null): NotificationDefaults {
  const raw = row?.notificationDefaults;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    return structuredClone(NOTIFICATION_DEFAULTS);
  const d = raw as Record<string, unknown>;
  return {
    news: typeof d.news === 'boolean' ? d.news : NOTIFICATION_DEFAULTS.news,
    eventReminder:
      typeof d.eventReminder === 'boolean' ? d.eventReminder : NOTIFICATION_DEFAULTS.eventReminder,
    eventReminderMinutes: readMinutes(d) ?? [...NOTIFICATION_DEFAULTS.eventReminderMinutes],
  };
}

/** Validate what Admin submitted; throws with an Indonesian message so the API can answer 400. */
export function normalizeNotificationDefaults(input: NotificationDefaults): NotificationDefaults {
  const minutes = sortReminders(input.eventReminderMinutes);
  const unknown = minutes.find((m) => !isChoice(m));
  if (unknown !== undefined)
    throw new Error(
      `Pengingat acara bawaan harus dipilih dari daftar yang tersedia (diterima: ${String(unknown)} menit).`,
    );
  if (minutes.length > EVENT_REMINDERS_MAX)
    throw new Error(`Pengingat acara bawaan paling banyak ${EVENT_REMINDERS_MAX}.`);
  return {
    news: Boolean(input.news),
    eventReminder: Boolean(input.eventReminder),
    eventReminderMinutes: minutes,
  };
}

/** The team's default for one preference category — what applies while a person has no row. */
export function categoryDefault(
  d: NotificationDefaults,
  category: NotificationPrefCategory,
): boolean {
  return category === 'news' ? d.news : d.eventReminder;
}

export async function getNotificationDefaults(): Promise<NotificationDefaults> {
  return parseNotificationDefaults(await readSettingsRow());
}

export async function upsertNotificationDefaults(
  input: NotificationDefaults,
): Promise<NotificationDefaults> {
  await upsertSettingsRow({ notificationDefaults: normalizeNotificationDefaults(input) });
  return parseNotificationDefaults(await readSettingsRow());
}
