/**
 * "Ubah nama pembicara": one row per speaker with its first line, a play button that jumps to that
 * line in the recording (Range request), and a name picked from the event's participants or typed.
 * An empty name falls back to the default label ("Pembicara 2").
 */
import {
  ActionIcon,
  Alert,
  Autocomplete,
  Button,
  Group,
  Loader,
  Modal,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { SPEAKER_NAME_MAX, speakerLabel } from '@server/event/note-speakers.format';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FiPlay, FiSave } from 'react-icons/fi';
import { useT } from '~/i18n';
import { type RecordingView, recordingKeys } from '~/lib/events-recordings-api';
import {
  fetchRecordingSpeakers,
  recordingAudioUrl,
  saveSpeakerNames,
} from '~/lib/events-recordings-live-api';
import { describeApiError } from '~/lib/http';
import { useApiMutation } from '~/lib/use-api-mutation';
import { speakerSamples } from './event-recordings.logic';

type Props = {
  opened: boolean;
  onClose: () => void;
  eventId: string;
  item: RecordingView;
  /** Names of the event's participants, offered as suggestions. */
  participants: string[];
};

const MS_PER_SECOND = 1000;

export function SpeakerNamesModal({ opened, onClose, eventId, item, participants }: Props) {
  const C = useT('eventRecordingLive');
  const mobile = useMediaQuery('(max-width: 48em)');
  const queryClient = useQueryClient();
  const audio = useRef<HTMLAudioElement>(null);
  const speakers = item.speakers;
  // The utterances are not in the list: they load for this recording when the dialog opens.
  const detail = useQuery({
    queryKey: recordingKeys.speakers(eventId, item.id),
    queryFn: () => fetchRecordingSpeakers(eventId, item.id),
    enabled: opened && speakers?.status === 'done',
  });
  const samples = useMemo(() => speakerSamples(detail.data?.utterances ?? []), [detail.data]);
  const [names, setNames] = useState<Record<string, string>>({});
  const suggestions = useMemo(
    () => [...new Set(participants.filter((p) => p.trim()))],
    [participants],
  );

  // Every opening starts from the names stored on the server.
  useEffect(() => {
    if (opened) setNames({ ...(speakers?.names ?? {}) });
  }, [opened, speakers]);

  const save = useApiMutation({
    mutationFn: (next: Record<string, string>) => saveSpeakerNames(eventId, item.id, next),
    successMessage: C.speakers.saved,
    errorTitle: C.speakers.saveFailed,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: recordingKeys.list(eventId) });
      onClose();
    },
  });

  const playFrom = (startMs: number) => {
    const el = audio.current;
    if (!el) return;
    el.currentTime = startMs / MS_PER_SECOND;
    void el.play();
  };

  const submit = () => {
    const next: Record<string, string> = {};
    for (const s of samples) next[String(s.speaker)] = (names[String(s.speaker)] ?? '').trim();
    void save.run(next);
  };

  return (
    <Modal opened={opened} onClose={onClose} title={C.speakers.title} fullScreen={mobile}>
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          {C.speakers.hint}
        </Text>
        {item.playable && (
          // biome-ignore lint/a11y/useMediaCaption: meeting audio has no caption track; its text is the transcript.
          <audio
            ref={audio}
            preload="none"
            controls
            src={recordingAudioUrl(eventId, item.id)}
            aria-label={C.player}
            style={{ width: '100%' }}
          />
        )}
        {detail.isPending && <Loader size="sm" aria-label={C.speakers.title} />}
        {detail.isError && (
          <Alert color="danger" title={C.speakers.loadFailed}>
            {describeApiError(detail.error)}
          </Alert>
        )}
        {detail.isSuccess && samples.length === 0 && <Text size="sm">{C.speakers.empty}</Text>}
        {samples.map((s) => {
          const key = String(s.speaker);
          const label = speakerLabel(s.speaker, {}, C.speakerDefault);
          return (
            <Stack key={key} gap={4}>
              <Group gap="xs" wrap="nowrap" align="flex-start">
                {item.playable && (
                  <Tooltip label={C.speakers.play(label)}>
                    <ActionIcon
                      variant="light"
                      aria-label={C.speakers.play(label)}
                      onClick={() => playFrom(s.startMs)}
                      style={{ flexShrink: 0 }}
                    >
                      <FiPlay size="1.25em" aria-hidden />
                    </ActionIcon>
                  </Tooltip>
                )}
                <Text size="sm" lineClamp={2} miw={0} style={{ flex: 1 }}>
                  <Text span fw={600}>
                    {label}:
                  </Text>{' '}
                  {s.text}
                </Text>
              </Group>
              <Autocomplete
                label={C.speakers.nameLabel(label)}
                placeholder={label}
                data={suggestions}
                value={names[key] ?? ''}
                onChange={(v) => setNames((prev) => ({ ...prev, [key]: v }))}
                maxLength={SPEAKER_NAME_MAX}
              />
            </Stack>
          );
        })}
        <Group justify="flex-end" gap="xs" wrap="wrap">
          <Button
            leftSection={<FiSave size="1.25em" aria-hidden />}
            loading={save.loading}
            disabled={samples.length === 0}
            onClick={submit}
          >
            {C.speakers.save}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
