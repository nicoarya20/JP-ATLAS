/**
 * The recordings of the minutes under the buttons (05-events #7b), one `NoteRecordingItem` each.
 * Polls while a recording is being transcribed or its speakers separated. Nothing is drawn while
 * there are none: the buttons above are the empty state.
 */
import { Stack, Title } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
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
/** How often an open live row is re-checked for "Terputus" (its threshold is minutes). */
export const LIVE_BADGE_TICK_MS = 30_000;

/**
 * Server time now, ticking every `LIVE_BADGE_TICK_MS` while `active`: the page's server time plus
 * what passed here since, so a wrong device clock does not matter.
 */
function useServerNow(loadedAt: number, active: boolean): number {
  const [mountedAt] = useState(() => Date.now());
  const [now, setNow] = useState(loadedAt);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(loadedAt + (Date.now() - mountedAt));
    tick();
    const id = setInterval(tick, LIVE_BADGE_TICK_MS);
    return () => clearInterval(id);
  }, [active, loadedAt, mountedAt]);
  return now;
}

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
  const nowMs = useServerNow(
    loadedAt,
    items.some((i) => i.status === 'recording'),
  );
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
            nowMs={nowMs}
          />
        );
      })}
    </Stack>
  );
}
