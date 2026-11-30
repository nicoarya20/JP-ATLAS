/**
 * The minutes badge of an event (05-events #10): Belum ada · Draf · Menunggu dikonfirmasi ·
 * Dikonfirmasi (N tugas). The detail shows it on its own; a list row names the section in front
 * ("Notulensi · Draf"). N is the server's `noteTasks`, the confirmed task outcomes.
 */
import type { EventNoteBadgeState } from '@server/event/events.note-badge';
import type { EventNoteStatus } from '@server/pm/enums';
import { FiCheckCircle, FiClock, FiEdit3, FiFileText } from 'react-icons/fi';
import type { PmLabel } from '~/lib/pm-labels';
import { NOTES_COPY as C } from './event-notes.copy';
import { taskCountLabel } from './event-outcomes.view';

const BADGES: Record<EventNoteBadgeState, PmLabel> = {
  none: { label: C.badgeNone, icon: FiFileText, color: 'gray' },
  draft: { label: C.badgeDraft, icon: FiEdit3, color: 'warn' },
  waiting_confirm: { label: C.badgeWaiting, icon: FiClock, color: 'warn' },
  confirmed: { label: C.badgeConfirmed, icon: FiCheckCircle, color: 'ok' },
};

/** Icon, words and colour of the badge; `prefix` goes in front ("Notulensi · …"). */
export function noteBadgeSpec(
  status: EventNoteStatus | null,
  tasks: number,
  prefix?: string,
): PmLabel {
  const base = BADGES[status ?? 'none'];
  const words = status === 'confirmed' ? `${base.label} ${taskCountLabel(tasks)}` : base.label;
  return { ...base, label: prefix ? `${prefix} · ${words}` : words };
}
