/**
 * The reminder offsets an Admin may pick as the team's default for new events (P9 A8, M09), in
 * minutes before the start. Kept apart from `settings-notification-defaults.ts` because the event
 * form and the Admin panel import it in the browser, and that module reaches the database.
 *
 * Every value sits inside what `POST /api/app/events` accepts (`app-events.schema.ts`: integers
 * 0..`EVENT_REMINDER_MINUTES_MAX`, at most `EVENT_REMINDERS_MAX`), so a default can always be saved.
 * Zero is left out on purpose: "0 menit sebelum" fires as the event starts, which is not a reminder.
 */
import { EVENT_REMINDER_OFFSETS_MIN } from './pm/enums';

/** Two days, one day, two hours, one hour, 30 and 15 minutes — longest first, like the form. */
export const TEAM_REMINDER_CHOICES_MIN: readonly number[] = [2880, 1440, 120, 60, 30, 15];

/** Today's built-in default (a day before, half an hour before), used while Admin set nothing. */
export const BUILT_IN_REMINDERS_MIN: readonly number[] = [...EVENT_REMINDER_OFFSETS_MIN];

/** Unique offsets, longest first — the one order the form, the panel and the stored row share. */
export function sortReminders(minutes: readonly number[]): number[] {
  return [...new Set(minutes)].sort((a, b) => b - a);
}

/**
 * The checkboxes a reminder field offers: the built-in pair, the team default and whatever the
 * value already holds (an older event may carry an offset no longer offered), so every ticked box
 * can also be unticked.
 */
export function reminderOptions(...lists: ReadonlyArray<readonly number[]>): number[] {
  return sortReminders([...BUILT_IN_REMINDERS_MIN, ...lists.flat()]);
}
