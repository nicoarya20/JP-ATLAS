/**
 * Pure view logic of the Trash page (wireframe "Sampah"): the tab labels with their counts, one
 * list out of the loaded pages, and the texts of one card. No React and no clock: every number
 * (days left, counts, cascade) is the server's, so the same input prints the same on server and client.
 */
import { METRICS } from '@server/metrics/config';
import { isoDateIn } from '@server/metrics/dates';
import { DEFAULT_LOCALE, type Locale, localeTag, NAMESPACES } from '~/i18n';
import type { TrashCounts, TrashItem, TrashTab } from './trash-api';

export const TRASH_TABS: readonly TrashTab[] = ['all', 'project', 'task', 'event'];

const copy = (locale: Locale) => NAMESPACES.trash[locale].view;

/** The chip on a card, by kind (Indonesian; `describeItem` takes a language). */
export const KIND_CHIP: Record<TrashItem['kind'], string> = NAMESPACES.trash.id.view.kinds;

/** How many items one tab holds: the sum of the kinds for `all`. */
export function tabCount(counts: TrashCounts, tab: TrashTab): number {
  return tab === 'all' ? counts.project + counts.task + counts.event : counts[tab];
}

/** The segments of the tab control: "Semua (5)", "Proyek (1)", "Tugas (3)", "Event (1)". */
export function tabOptions(
  counts: TrashCounts,
  locale: Locale = DEFAULT_LOCALE,
): { value: TrashTab; label: string }[] {
  return TRASH_TABS.map((value) => ({
    value,
    label: `${copy(locale).tabs[value]} (${tabCount(counts, value)})`,
  }));
}

/** Stable React key and highlight handle of an item: ids are unique per kind, not across kinds. */
export const itemKey = (item: Pick<TrashItem, 'kind' | 'id'>) => `${item.kind}:${item.id}`;

/**
 * One list out of the loaded pages, in the order the server sent them (newest delete first). A row
 * that moved to another page while the user was paging, or that two overlapping fetches both
 * returned, shows once.
 */
export function mergePages(pages: readonly { items: readonly TrashItem[] }[]): TrashItem[] {
  const seen = new Set<string>();
  const out: TrashItem[] = [];
  for (const page of pages) {
    for (const item of page.items) {
      const key = itemKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

const shortDates = new Map<Locale, Intl.DateTimeFormat>();
function shortDateFormat(locale: Locale): Intl.DateTimeFormat {
  let f = shortDates.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(localeTag(locale), {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC', // the team-zone calendar day is already decided below; a zone here would move it
    });
    shortDates.set(locale, f);
  }
  return f;
}

/** "6 Okt" / "6 Oct": the day of an instant in the team zone, without the year. */
export function formatShortDate(instant: string, locale: Locale = DEFAULT_LOCALE): string {
  const d = new Date(instant);
  if (Number.isNaN(d.getTime())) return '—';
  return shortDateFormat(locale).format(new Date(`${isoDateIn(d, METRICS.TIME_ZONE)}T00:00:00Z`));
}

/** What a card shows, as plain text, so the wording is tested without rendering. */
export type TrashCardView = {
  key: string;
  kind: TrashItem['kind'];
  chip: string;
  title: string;
  /** "Proyek Atlas · Dihapus oleh Dodi · 5 Okt · Sisa 28 hari" */
  info: string;
  /** Set while the project is in the Trash: the id "Lihat proyeknya" points at, and whether the caller can find it. */
  blocked: { projectId: string; visible: boolean } | null;
  restoreLabel: string;
  /** Screen-reader name of "Hapus permanen" (shown only when `can.purge` allows it). */
  purgeLabel: string;
};

function projectPart(item: TrashItem, locale: Locale): string | null {
  const TEXT = copy(locale);
  if (item.kind === 'project') return null;
  if (!item.project) return TEXT.noProject;
  return `${TEXT.project(item.project.name)}${item.projectInTrash ? ` ${TEXT.inTrash}` : ''}`;
}

/** Title, info line and restore label of one item, in the wireframe's wording. */
export function describeItem(item: TrashItem, locale: Locale = DEFAULT_LOCALE): TrashCardView {
  const TEXT = copy(locale);
  const KIND = TEXT.kinds;
  const title = item.kind === 'task' ? `#${item.number} ${item.title}` : titleOf(item);
  const cascade =
    item.kind === 'project' && item.cascade.tasks + item.cascade.events > 0
      ? TEXT.cascade(item.cascade.tasks, item.cascade.events)
      : null;
  const info = [
    projectPart(item, locale),
    item.deletedBy ? TEXT.deletedBy(item.deletedBy.name) : TEXT.deleterGone,
    formatShortDate(item.deletedAt, locale),
    TEXT.daysLeft(item.daysLeft),
    cascade,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');
  return {
    key: itemKey(item),
    kind: item.kind,
    chip: KIND[item.kind],
    title,
    info,
    blocked:
      item.kind !== 'project' && item.blockedBy
        ? { projectId: item.blockedBy.projectId, visible: item.blockedBy.visible }
        : null,
    restoreLabel: TEXT.restore(`${KIND[item.kind].toLowerCase()} ${title}`),
    purgeLabel: TEXT.purge(`${KIND[item.kind].toLowerCase()} ${title}`),
  };
}

function titleOf(item: Exclude<TrashItem, { kind: 'task' }>): string {
  return item.kind === 'project' ? item.name : item.title;
}
