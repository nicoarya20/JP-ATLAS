/**
 * The minutes badge of an event (05-events #10): Belum ada · Draf · Menunggu dikonfirmasi ·
 * Dikonfirmasi (N tugas). The detail shows it on its own; a list row names the section in front
 * ("Notulensi · Draf"). N is the server's `noteTasks`, the confirmed task outcomes.
 */
import type { EventNoteBadgeState } from '@server/event/events.note-badge';
import type { EventNoteStatus } from '@server/pm/enums';
import { FiCheckCircle, FiClock, FiEdit3, FiFileText } from 'react-icons/fi';
import { DEFAULT_LOCALE, type Locale, NAMESPACES } from '~/i18n';
import type { PmLabel } from '~/lib/pm-labels';
import { taskCountLabel } from './event-outcomes.view';

const badges = (locale: Locale): Record<EventNoteBadgeState, PmLabel> => {
  const C = NAMESPACES.events[locale].notes;
  return {
    none: { label: C.badgeNone, icon: FiFileText, color: 'gray' },
    draft: { label: C.badgeDraft, icon: FiEdit3, color: 'warn' },
    waiting_confirm: { label: C.badgeWaiting, icon: FiClock, color: 'warn' },
    confirmed: { label: C.badgeConfirmed, icon: FiCheckCircle, color: 'ok' },
  };
};

export function noteBadgeSpec(
  status: EventNoteStatus | null,
  tasks: number,
  prefix?: string,
  locale: Locale = DEFAULT_LOCALE,
): PmLabel {
  const base = badges(locale)[status ?? 'none'];
  const words =
    status === 'confirmed' ? `${base.label} ${taskCountLabel(tasks, locale)}` : base.label;
  return { ...base, label: prefix ? `${prefix} · ${words}` : words };
}
