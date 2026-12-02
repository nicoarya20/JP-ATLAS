/**
 * "Ekspor PDF" on the notes page: a small modal to tick the optional appendices (transcript,
 * photos), then "Buka pratinjau" opens the print page in a new tab. Disabled, with the reason,
 * until a human confirmed the meeting outcomes (owner decision 2 Dec 2026).
 */
import { Box, Button, Checkbox, Group, Modal, Stack, Text, Tooltip } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useState } from 'react';
import { FiExternalLink, FiFileText } from 'react-icons/fi';
import { useT } from '~/i18n';

/** The print page of one event's minutes with the chosen appendices. */
export function minutesPrintHref(eventId: string, transcript: boolean, photos: boolean): string {
  const q = new URLSearchParams();
  if (transcript) q.set('transcript', '1');
  if (photos) q.set('photos', '1');
  const query = q.toString();
  return `/app/events/${encodeURIComponent(eventId)}/minutes/print${query ? `?${query}` : ''}`;
}

type Props = { eventId: string; confirmed: boolean };

export function MinutesExportButton({ eventId, confirmed }: Props) {
  const M = useT('eventMinutes');
  const [opened, { open, close }] = useDisclosure(false);
  const [transcript, setTranscript] = useState(false);
  const [photos, setPhotos] = useState(false);
  const icon = <FiFileText size="1.25em" aria-hidden />;

  if (!confirmed) {
    return (
      <Tooltip label={M.exportDisabled} multiline maw={280}>
        {/* A disabled button fires no mouse events, so the wrapper carries the tooltip. */}
        <Box component="span" tabIndex={0} aria-label={M.exportDisabled}>
          <Button variant="default" leftSection={icon} disabled>
            {M.exportButton}
          </Button>
        </Box>
      </Tooltip>
    );
  }
  return (
    <>
      <Button variant="default" leftSection={icon} onClick={open}>
        {M.exportButton}
      </Button>
      <Modal opened={opened} onClose={close} title={M.modalTitle}>
        <Stack gap="md">
          <Text size="sm">{M.modalIntro}</Text>
          <Checkbox
            label={M.includeTranscript}
            description={M.includeTranscriptHint}
            checked={transcript}
            onChange={(e) => setTranscript(e.currentTarget.checked)}
          />
          <Checkbox
            label={M.includePhotos}
            checked={photos}
            onChange={(e) => setPhotos(e.currentTarget.checked)}
          />
          <Group justify="flex-end" gap="xs" wrap="wrap">
            <Button
              component="a"
              href={minutesPrintHref(eventId, transcript, photos)}
              target="_blank"
              rel="noopener"
              onClick={close}
              leftSection={<FiExternalLink size="1.25em" aria-hidden />}
            >
              {M.openPreview}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
