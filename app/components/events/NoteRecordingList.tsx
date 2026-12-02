/**
 * The recordings of the minutes under the buttons (05-events #7b), one `NoteRecordingItem` each.
 * Polls while a recording is being transcribed or its speakers separated. Nothing is drawn while
 * there are none: the buttons above are the empty state.
 */
import { Stack, Title } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useT } from '~/i18n';
import { type EventDetail, eventKeys } from '~/lib/events-api';
import {
  fetchNoteRecordings,
  type RecordingView,
  recordingKeys,
} from '~/lib/events-recordings-api';
import { listNeedsPolling, POLL_INTERVAL_MS } from './event-recordings.logic';
import { NoteRecordingItem } from './NoteRecordingItem';

type Props = {
  eventId: string;
  timeZone: string;
  initial: RecordingView[];
  loadedAt: number;
  canWrite: boolean;
  viewerId: string;
  canManage: boolean;
  onInsert: (block: string) => boolean;
};

const NO_PEOPLE: string[] = [];

export function NoteRecordingList({ initial, loadedAt, viewerId, canManage, ...rest }: Props) {
  const C = useT('eventOutcomes').recordings;
  const { data: items = [] } = useQuery({
    queryKey: recordingKeys.list(rest.eventId),
    queryFn: () => fetchNoteRecordings(rest.eventId),
    initialData: initial,
    initialDataUpdatedAt: loadedAt,
    // Only work that is genuinely running is polled; a stalled one waits for "Coba lagi".
    refetchInterval: (q) => (listNeedsPolling(q.state.data ?? []) ? POLL_INTERVAL_MS : false),
  });
  // The page already holds the event (seeded by its loader); read its participants, never fetch here.
  const { data: event } = useQuery<EventDetail>({
    queryKey: eventKeys.detail(rest.eventId),
    enabled: false,
  });
  const participants = event?.participants.map((p) => p.name) ?? NO_PEOPLE;
  if (items.length === 0) return null;
  return (
    <Stack gap="xs">
      <Title order={3}>{C.title}</Title>
      {items.map((item) => {
        const mine = item.uploadedBy?.id === viewerId;
        return (
          <NoteRecordingItem
            key={item.id}
            {...rest}
            item={item}
            canDelete={canManage || mine}
            canRename={rest.canWrite || mine}
            participants={participants}
            nowMs={loadedAt}
          />
        );
      })}
    </Stack>
  );
}
