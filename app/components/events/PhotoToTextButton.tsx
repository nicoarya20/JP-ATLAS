/**
 * "Foto catatan ✦" (05-events #7, "Cara lain" of ⑤b): pick a photo of a whiteboard or handwritten
 * notes; it is turned upright, scaled and stripped of EXIF on the device, uploaded, and read by the
 * AI. The text is inserted into the editor unsaved (the server never saves it). A failed read keeps
 * the photo on the server, so the message offers "Coba lagi" on that same photo.
 */
import { Alert, Button, FileButton, Group, Stack, Text, Tooltip } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { FiAlertTriangle, FiCamera, FiRefreshCw } from 'react-icons/fi';
import { notify } from '~/components/ui/notify';
import { DEFAULT_LOCALE, type Locale, NAMESPACES, useLocale, useT } from '~/i18n';
import { formatEventTime } from '~/lib/events-format';
import {
  PHOTO_ACCEPT,
  type PhotoReadResult,
  photoKeys,
  retryNotePhoto,
  uploadNotePhoto,
} from '~/lib/events-photos-api';
import { describeApiError } from '~/lib/http';
import { ImagePrepareError, prepareImage } from '~/lib/image-prepare';

type Failure = { message: string; sourceId: string | null };

type Props = {
  eventId: string;
  timeZone: string;
  /** Why the photo cannot be used now (AI off, read-only), or null when it can. */
  disabledReason: string | null;
  /** Receives the ready-to-insert block: "— Dari foto, 10.05 —" and the text read. */
  onText: (block: string) => void;
};

/** The block inserted into the editor for the text read from one photo. */
export const photoBlock = (
  createdAt: string,
  timeZone: string,
  text: string,
  locale: Locale = DEFAULT_LOCALE,
) =>
  NAMESPACES.eventOutcomes[locale].outcomes.photoBlock(
    formatEventTime(createdAt, timeZone, locale),
    text.trim(),
  );

export function PhotoToTextButton({ eventId, timeZone, disabledReason, onText }: Props) {
  const C = useT('eventOutcomes').outcomes;
  const AI_COPY = useT('eventOutcomes').ai;
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  const settle = async (res: PhotoReadResult) => {
    await queryClient.invalidateQueries({ queryKey: photoKeys.list(eventId) });
    if (res.ok) {
      setFailure(null);
      onText(photoBlock(res.source.createdAt, timeZone, res.text, locale));
      notify.success(C.photoInserted);
      return;
    }
    setFailure({ message: res.message, sourceId: res.source?.imageUrl ? res.source.id : null });
  };

  const run = async (work: () => Promise<PhotoReadResult>) => {
    setBusy(true);
    try {
      await settle(await work());
    } catch (err) {
      const message = err instanceof ImagePrepareError ? err.message : describeApiError(err);
      setFailure({ message, sourceId: null });
    } finally {
      setBusy(false);
    }
  };

  const onFile = (file: File | null) => {
    if (!file) return;
    void run(async () => uploadNotePhoto(eventId, await prepareImage(file)));
  };
  const retry = (sourceId: string) => void run(() => retryNotePhoto(eventId, sourceId));

  return (
    <Stack gap="xs">
      <Group gap="xs" wrap="wrap">
        <FileButton onChange={onFile} accept={PHOTO_ACCEPT} disabled={disabledReason !== null}>
          {(props) => (
            <Tooltip label={disabledReason} disabled={disabledReason === null} multiline maw={280}>
              <Button
                {...props}
                variant="default"
                leftSection={<FiCamera size="1.25em" aria-hidden />}
                loading={busy}
                disabled={disabledReason !== null}
              >
                {C.photoButton}
              </Button>
            </Tooltip>
          )}
        </FileButton>
        <Text size="xs" c="dimmed">
          {busy ? `${C.photoReading} ${AI_COPY.waitHint}` : C.photoNote}
        </Text>
      </Group>
      {disabledReason && (
        <Text size="xs" c="dimmed">
          {disabledReason}
        </Text>
      )}
      {failure && (
        <Alert
          color="danger"
          icon={<FiAlertTriangle size="1.25em" aria-hidden />}
          title={C.photoFailed}
        >
          <Stack gap="xs">
            <Text size="sm">{failure.message}</Text>
            {failure.sourceId && (
              <Group gap="xs" wrap="wrap">
                <Button
                  variant="light"
                  leftSection={<FiRefreshCw size="1.25em" aria-hidden />}
                  loading={busy}
                  onClick={() => failure.sourceId && retry(failure.sourceId)}
                >
                  {C.retry}
                </Button>
              </Group>
            )}
          </Stack>
        </Alert>
      )}
    </Stack>
  );
}
