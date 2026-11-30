/**
 * "Notulensi · Draf / Menunggu dikonfirmasi / Dikonfirmasi (N tugas)" on a list row whose minutes
 * have text (H-I8, 05-events #10); never the text itself.
 */
import { LabelBadge } from '~/components/pm/LabelBadge';
import type { EventListItem } from '~/lib/events-api';
import { noteBadgeSpec } from './event-note-badge';
import { NOTES_COPY as C } from './event-notes.copy';

export function EventNoteMark({
  event,
}: {
  event: Pick<EventListItem, 'hasNote' | 'noteStatus' | 'noteTasks'>;
}) {
  if (!event.hasNote || !event.noteStatus) return null;
  return <LabelBadge spec={noteBadgeSpec(event.noteStatus, event.noteTasks, C.title)} />;
}
