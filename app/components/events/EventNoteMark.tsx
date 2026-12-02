/**
 * "Notulensi · Draf / Menunggu dikonfirmasi / Dikonfirmasi (N tugas)" on a list row whose minutes
 * have text (H-I8, 05-events #10); never the text itself.
 */
import { LabelBadge } from '~/components/pm/LabelBadge';
import { useLocale, useT } from '~/i18n';
import type { EventListItem } from '~/lib/events-api';
import { noteBadgeSpec } from './event-note-badge';

export function EventNoteMark({
  event,
}: {
  event: Pick<EventListItem, 'hasNote' | 'noteStatus' | 'noteTasks'>;
}) {
  const C = useT('events').notes;
  const locale = useLocale();
  if (!event.hasNote || !event.noteStatus) return null;
  return <LabelBadge spec={noteBadgeSpec(event.noteStatus, event.noteTasks, C.title, locale)} />;
}
