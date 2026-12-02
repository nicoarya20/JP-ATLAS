/**
 * One recording of the minutes: time, length (from the row; a joined live WebM carries none), status
 * badges (recording, interrupted, separating speakers, failed), the player, the text with speaker
 * labels in the reader's language, "Sisipkan", "Ubah nama pembicara", "Coba lagi" and "Hapus" (T2).
 */
import { Badge, Button, Group, Paper, Spoiler, Stack, Text } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useQueryClient } from '@tanstack/react-query';
import { FiCornerDownLeft, FiEdit2, FiRefreshCw, FiTrash2 } from 'react-icons/fi';
import { WRAP_PRE_ANYWHERE } from '~/components/pm/text-wrap';
import { confirmAction } from '~/components/ui/confirmAction';
import { useLocale, useT } from '~/i18n';
import { formatEventTime } from '~/lib/events-format';
import {
  deleteNoteRecording,
  type RecordingView,
  recordingKeys,
  retryNoteRecording,
} from '~/lib/events-recordings-api';
import { fetchRecordingSpeakers, recordingAudioUrl } from '~/lib/events-recordings-live-api';
import { useApiMutation } from '~/lib/use-api-mutation';
import {
  formatDuration,
  isSeparating,
  liveBadge,
  recordingBlock,
  recordingErrorMessage,
  recordingText,
} from './event-recordings.logic';
import { SpeakerNamesModal } from './SpeakerNamesModal';

const STATUS_COLOR = { pending: 'gray', done: 'ok', failed: 'danger', recording: 'atlas' } as const;

export type NoteRecordingItemProps = {
  item: RecordingView;
  eventId: string;
  timeZone: string;
  canWrite: boolean;
  canDelete: boolean;
  /** The uploader or someone who may edit the notes may rename speakers. */
  canRename: boolean;
  /** Names of the event's participants, suggested when renaming speakers. */
  participants: string[];
  /** Server time now (ticking); an open live row without chunks for a while counts as interrupted. */
  nowMs: number;
  onInsert: (block: string) => boolean;
};

export function NoteRecordingItem(props: NoteRecordingItemProps) {
  const { item, eventId, timeZone, canWrite, canDelete, canRename, onInsert } = props;
  const C = useT('eventOutcomes').recordings;
  const L = useT('eventRecordingLive');
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [renaming, rename] = useDisclosure(false);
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
  const insert = useApiMutation({
    mutationFn: async () =>
      recordingText(
        item.transcript,
        item.speakers?.status === 'done' ? await fetchRecordingSpeakers(eventId, item.id) : null,
        L.speakerDefault,
      ),
    errorTitle: L.speakers.loadFailed,
    onSuccess: (labelled: string) => {
      onInsert(recordingBlock(item.createdAt, timeZone, labelled, locale));
    },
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
  const live = liveBadge(item, props.nowMs);
  // Text is offered only once the speakers settled, so it is never inserted twice in two shapes.
  const separating = isSeparating(item);
  // The list carries no utterances: the plain text is shown, the labelled lines load on insert.
  const text = item.status === 'done' && !separating ? (item.transcript ?? '') : '';
  const speakersFailed = item.speakers?.status === 'failed' || item.speakers?.stale === true;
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
          {live === 'interrupted' ? (
            <Badge variant="light" color="warn" tt="none">
              {L.badges.interrupted}
            </Badge>
          ) : (
            <Badge variant="light" color={STATUS_COLOR[item.status]} tt="none">
              {C.status[item.status]}
            </Badge>
          )}
          {separating && (
            <Badge variant="light" color="atlas" tt="none">
              {L.badges.separating}
            </Badge>
          )}
          {speakersFailed && (
            <Badge variant="light" color="gray" tt="none">
              {L.badges.speakersFailed}
            </Badge>
          )}
        </Group>
        {item.playable && (
          // biome-ignore lint/a11y/useMediaCaption: meeting audio has no caption track; its text is shown below.
          <audio
            preload="none"
            controls
            src={recordingAudioUrl(eventId, item.id)}
            aria-label={L.player}
            style={{ width: '100%' }}
          />
        )}
        {text ? (
          <Spoiler maxHeight={72} showLabel={L.showAll} hideLabel={L.showLess}>
            <Text size="sm" style={WRAP_PRE_ANYWHERE}>
              {text}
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
          {canWrite && text && (
            <Button
              variant="light"
              leftSection={<FiCornerDownLeft size="1.25em" aria-hidden />}
              loading={insert.loading}
              onClick={() => void insert.run(undefined)}
            >
              {C.insert}
            </Button>
          )}
          {canRename && item.speakers?.status === 'done' && (
            <Button
              variant="light"
              leftSection={<FiEdit2 size="1.25em" aria-hidden />}
              onClick={rename.open}
            >
              {L.speakers.open}
            </Button>
          )}
          {(item.status === 'failed' || item.stale || speakersFailed) && item.rawAvailable && (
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
      {item.speakers?.status === 'done' && (
        <SpeakerNamesModal
          opened={renaming}
          onClose={rename.close}
          eventId={eventId}
          item={item}
          participants={props.participants}
        />
      )}
    </Paper>
  );
}
