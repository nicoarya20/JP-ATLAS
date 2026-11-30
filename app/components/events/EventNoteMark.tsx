/** "Notulensi · Draf / Dikonfirmasi" on a list row whose minutes have text (H-I8); never the text itself. */
import { FiCheckCircle, FiClock, FiEdit3 } from 'react-icons/fi';
import { LabelBadge } from '~/components/pm/LabelBadge';
import type { EventListItem } from '~/lib/events-api';
import type { PmLabel } from '~/lib/pm-labels';
import { NOTES_COPY as C } from './event-notes.copy';

type NoteStatus = NonNullable<EventListItem['noteStatus']>;

/** Same icon and colour as the detail's Notulensi badge, with the section named in front. */
const NOTE_MARKS: Record<NoteStatus, PmLabel> = {
  draft: { label: `${C.title} · ${C.badgeDraft}`, icon: FiEdit3, color: 'warn' },
  waiting_confirm: { label: `${C.title} · ${C.badgeWaiting}`, icon: FiClock, color: 'warn' },
  confirmed: { label: `${C.title} · ${C.badgeConfirmed}`, icon: FiCheckCircle, color: 'ok' },
};

export function EventNoteMark({ event }: { event: Pick<EventListItem, 'hasNote' | 'noteStatus'> }) {
  if (!event.hasNote || !event.noteStatus) return null;
  return <LabelBadge spec={NOTE_MARKS[event.noteStatus]} />;
}
