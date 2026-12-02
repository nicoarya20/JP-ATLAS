/**
 * What the bell and the Inbox menu badge show for the counts (QC-08): a number for open
 * "Perlu Anda tanggapi" cards, a quiet dot (bell) or grey count (menu) when only unread news waits,
 * so a meeting reminder in "Kabar terbaru" no longer goes unnoticed. Pure, so tests need no render.
 */
import type { NavBadge } from '~/components/frame/nav';
import { NAMESPACES } from '~/i18n/registry';
import { DEFAULT_LOCALE, type Locale } from '~/i18n/types';
import type { InboxCounts } from '~/lib/inbox-api';
import { BELL_MAX } from './inbox.copy';

/** The number on the bell: `99+` past the limit, nothing at zero. */
export const bellLabel = (count: number): string | null =>
  count <= 0 ? null : count > BELL_MAX ? `${BELL_MAX}+` : String(count);

/** The bell's mark: a red number for action cards, else a dot for unread news, else nothing. */
export type BellMark = { kind: 'count'; label: string } | { kind: 'dot' } | { kind: 'none' };

export function bellMark(counts: InboxCounts): BellMark {
  const label = bellLabel(counts.action);
  if (label !== null) return { kind: 'count', label };
  return counts.infoUnread > 0 ? { kind: 'dot' } : { kind: 'none' };
}

/** The menu badge: red action count first; with none open, the unread news as a quiet grey count. */
export function inboxNavBadge(counts: InboxCounts, locale: Locale = DEFAULT_LOCALE): NavBadge {
  const BELL_COPY = NAMESPACES.inbox[locale].bell;
  if (counts.action > 0) {
    return {
      value: counts.action,
      color: 'red',
      tone: 'alert',
      tooltip: BELL_COPY.badgeTooltip(counts.action),
    };
  }
  return {
    value: Math.max(0, counts.infoUnread),
    color: 'gray',
    tone: 'info',
    tooltip: BELL_COPY.infoBadgeTooltip(counts.infoUnread),
  };
}
