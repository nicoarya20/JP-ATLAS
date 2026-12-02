/**
 * "Unggah rekaman ✦" (05-events #7b, "Cara lain" of ⑤b): after the consent tick, a recording is
 * uploaded and turned into text in the background. The text is inserted into the editor unsaved
 * (the server never saves it). The reader may close the dialog or leave; a failure keeps the file
 * on the server, so "Coba lagi" re-reads that same recording.
 */
import { Alert, Button, Group, Loader, Stack, Text, Tooltip } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useState } from 'react';
import { FiAlertTriangle, FiMic, FiRefreshCw } from 'react-icons/fi';
import { notify } from '~/components/ui/notify';
import { useLocale, useT } from '~/i18n';
import type { RecordingView } from '~/lib/events-recordings-api';
import { recordingBlock } from './event-recordings.logic';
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
  const locale = useLocale();
  const { eventId, timeZone, disabledReason, onText } = props;
  const [opened, { open, close }] = useDisclosure(false);
  const [retrying, setRetrying] = useState(false);

  const onDone = (source: RecordingView) => {
    const block = recordingBlock(source.createdAt, timeZone, source.transcript ?? '', locale);
    if (onText(block)) notify.success(C.inserted);
  };
  const { job, upload, retry, dismiss } = useRecordingJob(eventId, onDone);
  const busy = job.kind === 'uploading' || job.kind === 'processing';

  const onRetry = async (id: string) => {
    setRetrying(true);
    await retry(id);
    setRetrying(false);
  };

  return (
    <Stack gap="xs">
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
      {disabledReason && (
        <Text size="xs" c="dimmed">
          {disabledReason}
        </Text>
      )}
      {job.kind === 'processing' && (
        <Group gap="xs" wrap="nowrap" align="flex-start" aria-live="polite">
          <Loader size="1.25em" />
          <Text size="sm" miw={0} style={{ flex: 1 }}>
            {C.processing}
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
    </Stack>
  );
}
