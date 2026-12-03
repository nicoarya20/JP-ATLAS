/**
 * The ways from the Notulensi section into the notes steps (05-events #14 #17): "Notulensi AI ✦"
 * and "Lanjut ke hasil rapat ›" while the minutes are open, then "Periksa hasil" for whoever may
 * confirm the sorted outcomes, or "Lihat hasil" for everyone else. Closed minutes (outcomes
 * confirmed, or a personal event marked final) offer "Buka notulensi" and "Ekspor PDF", the one
 * export entry on the detail page; it is hidden, not disabled, while the export is not allowed.
 */
import { Button, Group, Text } from '@mantine/core';
import type { EventNoteStatus } from '@server/pm/enums';
import { FiBookOpen, FiCheckSquare, FiEye } from 'react-icons/fi';
import { Link } from 'react-router';
import { useT } from '~/i18n';
import { FROM_EVENT_DETAIL } from '~/lib/event-return';
import type { EventDetail } from '~/lib/events-api';
import { eventNotesHref } from '~/lib/events-outcomes-api';
import { MinutesExportButton } from './MinutesExportButton';
import { minutesExportBlock } from './minutes-export.rule';

type Props = {
  event: Pick<EventDetail, 'id' | 'project' | 'canceledAt'>;
  status: EventNoteStatus | null;
  /** The saved minutes have words. */
  hasText: boolean;
  /** The viewer may write the minutes now (`canEditNote`). */
  editable: boolean;
  /** The viewer may confirm the outcomes; unknown (null) reads as "may not". */
  canConfirm: boolean | null;
};

export function EventNoteEntry({ event, status, hasText, editable, canConfirm }: Props) {
  const C = useT('events').notes;
  if (minutesExportBlock(event.project !== null, status, false) === null) {
    return (
      <Group gap="xs" wrap="wrap">
        <Button
          component={Link}
          to={eventNotesHref(event.id)}
          state={FROM_EVENT_DETAIL}
          variant="subtle"
          leftSection={<FiBookOpen size="1.25em" aria-hidden />}
        >
          {C.openNotes}
        </Button>
        <MinutesExportButton eventId={event.id} />
      </Group>
    );
  }
  if (event.canceledAt) return null;
  if (status === 'waiting_confirm') {
    const review = canConfirm === true;
    return (
      <Group gap="xs" wrap="wrap">
        <Button
          component={Link}
          to={eventNotesHref(event.id, 'tugas')}
          state={FROM_EVENT_DETAIL}
          variant={review ? 'filled' : 'light'}
          leftSection={
            review ? (
              <FiCheckSquare size="1.25em" aria-hidden />
            ) : (
              <FiEye size="1.25em" aria-hidden />
            )
          }
        >
          {review ? C.reviewResult : C.seeResult}
        </Button>
      </Group>
    );
  }
  if (!editable) return null;
  return (
    <Group gap="xs" wrap="wrap">
      <Button
        component={Link}
        to={eventNotesHref(event.id, 'teks')}
        state={FROM_EVENT_DETAIL}
        variant="default"
      >
        {C.notesEntry}
      </Button>
      <Text size="sm" c="dimmed">
        {C.notesEntryHint}
      </Text>
      {event.project && hasText && (
        <Button
          component={Link}
          to={eventNotesHref(event.id, 'teks')}
          state={FROM_EVENT_DETAIL}
          variant="light"
        >
          {C.toOutcomes}
        </Button>
      )}
    </Group>
  );
}
