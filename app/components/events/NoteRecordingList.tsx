/**
 * The recordings of the minutes under the buttons (05-events #7b): time, length, status, the text,
 * "Sisipkan" and "Hapus" behind a T2 dialog (the recording is gone for good; the text already
 * inserted stays). Nothing is drawn while there are none: the buttons above are the empty state.
 */
import { Badge, Button, Group, Paper, Spoiler, Stack, Text, Title } from '@mantine/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FiCornerDownLeft, FiRefreshCw, FiTrash2 } from 'react-icons/fi';
import { WRAP_PRE_ANYWHERE } from '~/components/pm/text-wrap';
import { confirmAction } from '~/components/ui/confirmAction';
import { useLocale, useT } from '~/i18n';
import { formatEventTime } from '~/lib/events-format';
import {
  deleteNoteRecording,
  fetchNoteRecordings,
  type RecordingView,
  recordingKeys,
  retryNoteRecording,
} from '~/lib/events-recordings-api';
import { useApiMutation } from '~/lib/use-api-mutation';
import {
  formatDuration,
  POLL_INTERVAL_MS,
  recordingBlock,
  recordingErrorMessage,
} from './event-recordings.logic';

const STATUS_COLOR = { pending: 'gray', done: 'ok', failed: 'danger', recording: 'atlas' } as const;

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

type ItemProps = Pick<Props, 'eventId' | 'timeZone' | 'canWrite' | 'onInsert'> & {
  item: RecordingView;
  canDelete: boolean;
};

function RecordingItem({ item, eventId, timeZone, canWrite, canDelete, onInsert }: ItemProps) {
  const C = useT('eventOutcomes').recordings;
  const locale = useLocale();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: recordingKeys.list(eventId) });
  const remove = useApiMutation({
    mutationFn: () => deleteNoteRecording(eventId, item.id),
    successMessage: C.deleted,
    errorTitle: C.deleteFailed,
    onSuccess: refresh,
  });
  const retry = useApiMutation({
    mutationFn: () => retryNoteRecording(eventId, item.id),
    successMessage: C.retryStarted,
    errorTitle: C.retryFailed,
    onSuccess: refresh,
  });
  const askDelete = () =>
    confirmAction({
      title: C.deleteTitle,
      body: C.deleteBody,
      confirmLabel: C.delete,
      danger: true,
      onConfirm: () => void remove.run(undefined),
    });
  const time = formatEventTime(item.createdAt, timeZone, locale);
  return (
    <Paper withBorder p="sm">
      <Stack gap={6} miw={0}>
        <Group gap="xs" wrap="wrap">
          <Text fw={600} size="sm">
            {C.at(time)}
          </Text>
          <Text size="xs" c="dimmed">
            {formatDuration(item.durationSeconds)}
          </Text>
          <Badge variant="light" color={STATUS_COLOR[item.status]} tt="none">
            {C.status[item.status]}
          </Badge>
        </Group>
        {item.transcript ? (
          <Spoiler maxHeight={72} showLabel="Tampilkan semua" hideLabel="Sembunyikan">
            <Text size="sm" style={WRAP_PRE_ANYWHERE}>
              {item.transcript}
            </Text>
          </Spoiler>
        ) : (
          <Text size="sm" c="dimmed">
            {item.status === 'failed'
              ? recordingErrorMessage(item.errorCode, locale)
              : C.noTranscript}
          </Text>
        )}
        <Group gap="xs" wrap="wrap">
          {canWrite && item.transcript && (
            <Button
              variant="light"
              leftSection={<FiCornerDownLeft size="1.25em" aria-hidden />}
              onClick={() =>
                item.transcript &&
                onInsert(recordingBlock(item.createdAt, timeZone, item.transcript, locale))
              }
            >
              {C.insert}
            </Button>
          )}
          {(item.status === 'failed' || item.stale) && item.rawAvailable && (
            <Button
              variant="light"
              leftSection={<FiRefreshCw size="1.25em" aria-hidden />}
              loading={retry.loading}
              onClick={() => void retry.run(undefined)}
            >
              {C.retry}
            </Button>
          )}
          {canDelete && (
            <Button
              variant="subtle"
              color="danger"
              leftSection={<FiTrash2 size="1.25em" aria-hidden />}
              loading={remove.loading}
              onClick={askDelete}
            >
              {C.delete}
            </Button>
          )}
        </Group>
      </Stack>
    </Paper>
  );
}

export function NoteRecordingList({ initial, loadedAt, viewerId, canManage, ...rest }: Props) {
  const C = useT('eventOutcomes').recordings;
  const { data: items = [] } = useQuery({
    queryKey: recordingKeys.list(rest.eventId),
    queryFn: () => fetchNoteRecordings(rest.eventId),
    initialData: initial,
    initialDataUpdatedAt: loadedAt,
    // Only a recording that is genuinely running is polled; a stalled one waits for "Coba lagi".
    refetchInterval: (q) =>
      q.state.data?.some((r) => r.status === 'pending' && !r.stale) ? POLL_INTERVAL_MS : false,
  });
  if (items.length === 0) return null;
  return (
    <Stack gap="xs">
      <Title order={3}>{C.title}</Title>
      {items.map((item) => (
        <RecordingItem
          key={item.id}
          {...rest}
          item={item}
          canDelete={canManage || item.uploadedBy?.id === viewerId}
        />
      ))}
    </Stack>
  );
}
