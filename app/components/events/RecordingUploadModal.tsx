/** The upload dialog of "Unggah rekaman ✦": consent tick, file picker, size pre-check, progress bar. */
import { Alert, Button, Checkbox, FileButton, Modal, Progress, Stack, Text } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { useEffect, useState } from 'react';
import { FiAlertTriangle, FiUpload } from 'react-icons/fi';
import { useLocale, useT } from '~/i18n';
import { RECORDING_ACCEPT } from '~/lib/events-recordings-api';
import { checkRecordingSize } from './event-recordings.logic';
import type { RecordingJob } from './useRecordingJob';

type Props = {
  opened: boolean;
  onClose: () => void;
  job: RecordingJob;
  onFile: (file: File) => Promise<void>;
};

export function RecordingUploadModal({ opened, onClose, job, onFile }: Props) {
  const C = useT('eventOutcomes').recordings;
  const locale = useLocale();
  const [consent, setConsent] = useState(false);
  const [sizeError, setSizeError] = useState<string | null>(null);
  // Same breakpoint the AppShell collapses at, so a phone gets the full-screen dialog.
  const mobile = useMediaQuery('(max-width: 48em)');
  const uploading = job.kind === 'uploading';

  // The parent outlives the dialog: every opening (and closing) starts without a tick.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `opened` is the trigger, not a value read inside.
  useEffect(() => {
    setConsent(false);
    setSizeError(null);
  }, [opened]);

  const pick = async (file: File | null) => {
    if (!file) return;
    const problem = checkRecordingSize(file.size, locale);
    setSizeError(problem);
    if (problem) return;
    await onFile(file);
    onClose();
  };

  return (
    <Modal opened={opened} onClose={onClose} title={C.modalTitle} fullScreen={mobile}>
      <Stack gap="sm">
        <Checkbox
          checked={consent}
          onChange={(e) => setConsent(e.currentTarget.checked)}
          label={C.consent}
          description={consent ? undefined : C.consentHint}
          disabled={uploading}
        />
        <FileButton onChange={(f) => void pick(f)} accept={RECORDING_ACCEPT}>
          {(props) => (
            <Button
              {...props}
              leftSection={<FiUpload size="1.25em" aria-hidden />}
              disabled={!consent}
              loading={uploading}
            >
              {C.pickFile}
            </Button>
          )}
        </FileButton>
        <Text size="xs" c="dimmed">
          {C.formats}
        </Text>
        <Text size="xs" c="dimmed">
          {C.sentToAi}
        </Text>
        {sizeError && (
          <Alert color="danger" icon={<FiAlertTriangle size="1.25em" aria-hidden />}>
            {sizeError}
          </Alert>
        )}
        {job.kind === 'uploading' && (
          <Stack gap={4} aria-live="polite">
            <Progress value={job.percent} aria-label={C.uploading(job.percent)} />
            <Text size="xs" c="dimmed">
              {C.uploading(job.percent)}
            </Text>
          </Stack>
        )}
      </Stack>
    </Modal>
  );
}
