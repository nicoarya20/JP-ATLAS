/**
 * Pure rules of the "Terlambat" card (H-C10): which card it is, the due line under its title and
 * the checks of "Geser tenggat". "Today" is the team-zone day of the loader's clock, never the
 * browser's own date.
 */
import { diffDays, isoDateIn } from '@server/metrics/dates';
import type { IsoDate } from '@server/metrics/types';
import { formatCalendarDate } from '~/components/ui/DateText';
import { NAMESPACES } from '~/i18n/registry';
import { DEFAULT_LOCALE, type Locale } from '~/i18n/types';
import type { InboxItem } from '~/lib/inbox-api';
import type { InboxClock } from '~/lib/inbox-view';
import { RESCHEDULE_REASON_MIN } from './overdue.copy';

export const OVERDUE_CARD_KIND = 'task_overdue';

/** Whether the card is the "Terlambat" one, with its three actions. */
export const isOverdueCard = (item: Pick<InboxItem, 'kind' | 'ref'>) =>
  item.kind === OVERDUE_CARD_KIND && item.ref.type === 'task';

/** The team-zone day of the clock. */
export const clockToday = (clock: InboxClock): IsoDate =>
  isoDateIn(new Date(clock.now), clock.timeZone);

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "Tenggat 20 November 2026 · terlambat 7 hari", or null when the card carries no due date. */
export function overdueLine(item: InboxItem, clock: InboxClock): string | null {
  const due = item.payload.dueDate;
  if (typeof due !== 'string' || !ISO_DAY.test(due)) return null;
  const locale = clock.locale ?? DEFAULT_LOCALE;
  return NAMESPACES.inbox[locale].overdue.dueLine(
    formatCalendarDate(due, locale),
    diffDays(due, clockToday(clock)),
  );
}

export type RescheduleValues = { dueDate: string | null; reason: string };
export type RescheduleProblems = { dueDate: string | null; reason: string | null };

/** What stops "Simpan tenggat baru": no date, a date before today, or a reason too short. */
export function rescheduleProblems(
  v: RescheduleValues,
  today: IsoDate,
  locale: Locale = DEFAULT_LOCALE,
): RescheduleProblems {
  const OVERDUE_COPY = NAMESPACES.inbox[locale].overdue;
  const dueDate = !v.dueDate
    ? OVERDUE_COPY.dueRequired
    : v.dueDate < today
      ? OVERDUE_COPY.dueInPast
      : null;
  // Code points, like the server's note rules, so an emoji counts as one character.
  const reason =
    [...v.reason.trim()].length < RESCHEDULE_REASON_MIN ? OVERDUE_COPY.reasonRequired : null;
  return { dueDate, reason };
}
