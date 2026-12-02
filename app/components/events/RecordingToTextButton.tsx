/**
 * "Rekam rapat" (live recording, `LiveRecordingModal`) and "Unggah rekaman ✦" (05-events #7b, "Cara lain" of ⑤b): after the consent tick, a recording is
 * uploaded and turned into text in the background. The text is inserted into the editor unsaved
 * (the server never saves it). The reader may close the dialog or leave; a failure keeps the file
 * on the server, so "Coba lagi" re-reads that same recording.
 */
import { Alert, Button, Group, Loader, Stack, Text, Tooltip } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useState } from 'react';
import { FiAlertTriangle, FiMic, FiRadio, FiRefreshCw } from 'react-icons/fi';
import { notify } from '~/components/ui/notify';
import { useLocale, useT } from '~/i18n';
import type { RecordingSpeakerDetail, RecordingView } from '~/lib/events-recordings-api';
import { fetchRecordingSpeakers } from '~/lib/events-recordings-live-api';
import { describeApiError } from '~/lib/http';
import { recordingBlock, recordingText } from './event-recordings.logic';
import { LiveRecordingModal } from './LiveRecordingModal';
import { RecordingUploadModal } from './RecordingUploadModal';
import { useRecordingJob } from './useRecordingJob';

type Props = {
  eventId: string;
  timeZone: string;
  /** Why a recording cannot be used now (speech-to-text off, storage off, read-only), or null. */
  disabledReason: string | null;
  /** Inserts the block; false when it did not fit (the parent has already said why). */
  onText: (block: string) => boolean;
};

export function RecordingToTextButton(props: Props) {
  const C = useT('eventOutcomes').recordings;
  const L = useT('eventRecordingLive');
  const locale = useLocale();
  const { eventId, timeZone, disabledReason, onText } = props;
  const [opened, { open, close }] = useDisclosure(false);
  const [liveOpened, liveModal] = useDisclosure(false);
  const [retrying, setRetrying] = useState(false);

  const onDone = async (source: RecordingView) => {
    let speakers: RecordingSpeakerDetail | null = null;
    if (source.speakers?.status === 'done') {
      try {
        speakers = await fetchRecordingSpeakers(eventId, source.id);
      } catch (err) {
        // The text still goes in, unlabelled; "Sisipkan" on the recording can add the labelled lines.
        notify.error(L.speakers.loadFailed, describeApiError(err));
      }
    }
    const text = recordingText(source.transcript, speakers, L.speakerDefault);
    const block = recordingBlock(source.createdAt, timeZone, text, locale);
    if (onText(block)) notify.success(C.inserted);
  };
  const { job, upload, retry, track, dismiss } = useRecordingJob(eventId, onDone);
  const busy = job.kind === 'uploading' || job.kind === 'processing';

  const onRetry = async (id: string) => {
    setRetrying(true);
    await retry(id);
    setRetrying(false);
  };

  return (
    <Stack gap="xs">
      <Group gap="xs" wrap="wrap">
        <Tooltip label={disabledReason} disabled={disabledReason === null} multiline maw={280}>
          <Button
            leftSection={<FiRadio size="1.25em" aria-hidden />}
            disabled={disabledReason !== null || busy}
            onClick={liveModal.open}
          >
            {L.button}
          </Button>
        </Tooltip>
        <Tooltip label={disabledReason} disabled={disabledReason === null} multiline maw={280}>
          <Button
            variant="default"
            leftSection={<FiMic size="1.25em" aria-hidden />}
            disabled={disabledReason !== null || busy}
            onClick={open}
          >
            {C.button}
          </Button>
        </Tooltip>
      </Group>
      {disabledReason && (
        <Text size="xs" c="dimmed">
          {disabledReason}
        </Text>
      )}
      {job.kind === 'processing' && (
        <Group gap="xs" wrap="nowrap" align="flex-start" aria-live="polite">
          <Loader size="1.25em" />
          <Text size="sm" miw={0} style={{ flex: 1 }}>
            {job.separating ? L.separating : C.processing}
          </Text>
        </Group>
      )}
      {job.kind === 'failed' && (
        <Alert
          color="danger"
          icon={<FiAlertTriangle size="1.25em" aria-hidden />}
          title={C.failedTitle}
          withCloseButton
          onClose={dismiss}
        >
          <Stack gap="xs">
            <Text size="sm">{job.message}</Text>
            {job.retryId && (
              <Group gap="xs" wrap="wrap">
                <Button
                  variant="light"
                  leftSection={<FiRefreshCw size="1.25em" aria-hidden />}
                  loading={retrying}
                  onClick={() => job.retryId && void onRetry(job.retryId)}
                >
                  {C.retry}
                </Button>
              </Group>
            )}
          </Stack>
        </Alert>
      )}
      <RecordingUploadModal opened={opened} onClose={close} job={job} onFile={upload} />
      <LiveRecordingModal
        eventId={eventId}
        opened={liveOpened}
        onClose={liveModal.close}
        onFinished={(source) => track(source.id)}
      />
    </Stack>
  );
}
