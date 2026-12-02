/**
 * Pure view logic of the Inbox: day sections, relative times and the lines under a card's sentence.
 * No React and no browser clock: `now` and the team zone come from the loader, and the day bucket of
 * each card was decided by the server, so server and browser print the same text (R03 D9).
 */
import { NAMESPACES } from '~/i18n/registry';
import { DEFAULT_LOCALE, type Locale } from '~/i18n/types';
import type { InboxGroup, InboxItem, InboxLane } from './inbox-api';
import { formatLeaveRange } from './leave-view';
import { formatShortDay, formatTimeOfDay } from './time-of-day';

/** "Now" as the loader saw it, the team zone every clock time is shown in and the reader's language (Indonesian when absent). */
export type InboxClock = { now: number; timeZone: string; locale?: Locale };

const copyOf = (locale: Locale = DEFAULT_LOCALE) => NAMESPACES.inbox[locale];

const MS_MINUTE = 60_000;
const MS_HOUR = 60 * MS_MINUTE;
const GROUP_ORDER: readonly InboxGroup[] = ['today', 'yesterday', 'older'];

/** A run of cards under one heading; the work queue is one section without a heading. */
export type InboxSection = { key: string; heading: string | null; items: InboxItem[] };

/** Cards under one heading per day (today, yesterday, older), in the order the server sent them. */
export function groupInbox(
  items: readonly InboxItem[],
  locale: Locale = DEFAULT_LOCALE,
): InboxSection[] {
  const headings = copyOf(locale).groups;
  return GROUP_ORDER.flatMap((group) => {
    const inGroup = items.filter((i) => i.group === group);
    return inGroup.length > 0 ? [{ key: group, heading: headings[group], items: inGroup }] : [];
  });
}

/** The work queue is one flat list, newest first; only the news lane is read by day. */
export function sectionsFor(
  lane: InboxLane,
  items: readonly InboxItem[],
  locale: Locale = DEFAULT_LOCALE,
): InboxSection[] {
  if (lane === 'info') return groupInbox(items, locale);
  return items.length > 0 ? [{ key: 'open', heading: null, items: [...items] }] : [];
}

/**
 * "10 menit lalu" / "10 minutes ago", "3 jam lalu" inside today, "Kemarin 16.40" for yesterday and "15 Okt 09.15" before
 * that. A card older than an hour never reads "x menit": the wording follows the server's day bucket.
 */
export function relativeTime(iso: string, group: InboxGroup, clock: InboxClock): string {
  const copy = copyOf(clock.locale);
  const diff = clock.now - Date.parse(iso);
  if (group === 'today') {
    if (diff < MS_MINUTE) return copy.now;
    if (diff < MS_HOUR) return copy.minutesAgo(Math.floor(diff / MS_MINUTE));
    return copy.hoursAgo(Math.floor(diff / MS_HOUR));
  }
  const time = formatTimeOfDay(iso, clock.timeZone, clock.locale);
  if (group === 'yesterday') return `${copy.yesterday} ${time}`;
  return `${formatShortDay(iso, clock.timeZone, clock.locale)} ${time}`;
}

type Payload = Record<string, unknown>;
const str = (p: Payload, key: string) => (typeof p[key] === 'string' ? (p[key] as string) : null);
const num = (p: Payload, key: string) => (typeof p[key] === 'number' ? (p[key] as number) : null);

/** The sentence a card shows; a kind this build does not know still reads as news, not as a blank. */
export const headlineOf = (item: InboxItem, locale: Locale = DEFAULT_LOCALE) =>
  item.sentence ?? copyOf(locale).unknownSentence;

/** The leave range of a leave card, "14–16 Okt 2026 · 3 hari", or null when the payload lacks dates. */
function leaveLine(p: Payload, locale: Locale | undefined): string | null {
  const start = str(p, 'startDate');
  const end = str(p, 'endDate');
  if (!start || !end) return null;
  const days = num(p, 'days');
  const range = formatLeaveRange(start, end, locale);
  return days === null ? range : `${range} · ${copyOf(locale).leaveDays(days)}`;
}

/**
 * The lines between the sentence and the "Proyek · waktu" line: the task or event the card is about,
 * its excerpt, the leave range. Only what the payload snapshot holds, so no extra request per card.
 */
export function detailLines(item: InboxItem, clock: InboxClock): string[] {
  const p = item.payload;
  const lines: string[] = [];
  const title = str(p, 'title');
  const number = num(p, 'number');
  if (item.ref.type === 'task' || item.ref.type === 'comment') {
    if (number !== null && title) lines.push(`#${number} ${title}`);
  } else if (item.ref.type === 'event') {
    if (title) lines.push(title);
    const startsAt = str(p, 'startsAt');
    if (startsAt)
      lines.push(
        `${formatShortDay(startsAt, clock.timeZone, clock.locale)} · ${formatTimeOfDay(startsAt, clock.timeZone, clock.locale)}`,
      );
  } else if (item.ref.type === 'leave') {
    const range = leaveLine(p, clock.locale);
    if (range) lines.push(range);
  }
  const excerpt = str(p, 'excerpt');
  if (excerpt) lines.push(`"${excerpt}"`);
  return lines;
}

/** "Proyek Atlas · 10 menit lalu", or just the time when the card has no project (leave, account). */
export function contextLine(item: InboxItem, clock: InboxClock): string {
  const at = relativeTime(
    item.lane === 'action' ? item.createdAt : item.updatedAt,
    item.group,
    clock,
  );
  const project = str(item.payload, 'projectName');
  return project ? `${project} · ${at}` : at;
}
