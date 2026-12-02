/**
 * "Rekam rapat" dialog (full screen on a phone): consent → microphone → recording (clock, unsent
 * badge, "Selesai merekam" and "Batalkan" behind T2 dialogs) → sending the rest → processing. While
 * recording or sending it cannot be closed; a remembered unfinished session is offered on opening.
 */
import { Alert, Badge, Button, Checkbox, Group, Loader, Modal, Stack, Text } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { useEffect, useState } from 'react';
import { FiAlertTriangle, FiMic, FiSend, FiSquare, FiTrash2 } from 'react-icons/fi';
import { confirmAction } from '~/components/ui/confirmAction';
import { useT } from '~/i18n';
import type { RecordingView } from '~/lib/events-recordings-api';
import { formatDuration } from './event-recordings.logic';
import { type LivePhase, useLiveRecording } from './useLiveRecording';

type Props = {
  eventId: string;
  opened: boolean;
  onClose: () => void;
  /** Transcription started: the caller follows the row until its text is ready. */
  onFinished: (source: RecordingView) => void;
};

const MS_PER_SECOND = 1000;
/** Phases during which closing would lose the meeting. */
const LOCKED: ReadonlySet<LivePhase['kind']> = new Set(['asking', 'recording', 'sending']);

function Warn({ children }: { children: string }) {
  return (
    <Alert color="warn" icon={<FiAlertTriangle size="1.25em" aria-hidden />}>
      <Text size="sm">{children}</Text>
    </Alert>
  );
}

export function LiveRecordingModal({ eventId, opened, onClose, onFinished }: Props) {
  const C = useT('eventRecordingLive');
  const mobile = useMediaQuery('(max-width: 48em)');
  const live = useLiveRecording(eventId, opened, onFinished);
  const { phase } = live;
  const [consent, setConsent] = useState(false);
  const locked = LOCKED.has(phase.kind);

  // Each opening asks for the tick again, as the upload dialog does.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `opened` is the trigger, not a value read inside.
  useEffect(() => setConsent(false), [opened]);

  const askStop = () =>
    confirmAction({
      title: C.stopConfirm.title,
      body: C.stopConfirm.body,
      confirmLabel: C.stopConfirm.confirm,
      onConfirm: live.stop,
    });
  const askDiscard = (sourceId?: string) =>
    confirmAction({
      title: C.cancelConfirm.title,
      body: C.cancelConfirm.body,
      confirmLabel: C.cancelConfirm.confirm,
      danger: true,
      onConfirm: () => void live.discard(sourceId),
    });
  const askAcceptGaps = () =>
    confirmAction({
      title: C.gaps.confirmTitle,
      body: C.gaps.confirmBody,
      confirmLabel: C.gaps.confirm,
      danger: true,
      onConfirm: () => live.sendRest(true),
    });

  const askSkipRefused = () =>
    confirmAction({
      title: C.skipRefused.title,
      body: C.skipRefused.body,
      confirmLabel: C.skipRefused.confirm,
      danger: true,
      onConfirm: () => void live.skipRefused(),
    });
  const askFinishOrphan = () =>
    confirmAction({
      title: C.orphanFinish.title,
      body: C.orphanFinish.body,
      confirmLabel: C.orphanFinish.confirm,
      onConfirm: () => void live.finishOrphan(),
    });

  const discardButton = (sourceId?: string) => (
    <Button
      variant="subtle"
      color="danger"
      leftSection={<FiTrash2 size="1.25em" aria-hidden />}
      loading={live.discarding}
      onClick={() => askDiscard(sourceId)}
    >
      {phase.kind === 'recording' ? C.recording.cancel : C.resume.discard}
    </Button>
  );

  const body = () => {
    switch (phase.kind) {
      case 'consent':
        return (
          <>
            <Text size="sm">{C.consent.body}</Text>
            <Checkbox
              checked={consent}
              onChange={(e) => setConsent(e.currentTarget.checked)}
              label={C.consent.tick}
              description={consent ? undefined : C.consent.hint}
            />
            <Group>
              <Button
                leftSection={<FiMic size="1.25em" aria-hidden />}
                disabled={!consent}
                onClick={() => void live.start()}
              >
                {C.consent.start}
              </Button>
            </Group>
          </>
        );
      case 'asking':
        return (
          <Group gap="xs" wrap="nowrap" aria-live="polite">
            <Loader size="1.25em" />
            <Text size="sm">{C.permission.asking}</Text>
          </Group>
        );
      case 'denied':
      case 'unsupported':
        return (
          <>
            <Warn>{phase.kind === 'denied' ? C.permission.denied : C.permission.unsupported}</Warn>
            {phase.kind === 'denied' && (
              <Group>
                <Button variant="light" onClick={() => void live.start()}>
                  {C.permission.retry}
                </Button>
              </Group>
            )}
          </>
        );
      case 'recording':
        return (
          <>
            <Group gap="sm" wrap="wrap" aria-live="polite">
              <Badge
                color="danger"
                variant="light"
                tt="none"
                leftSection={<FiMic size="1.25em" aria-hidden />}
              >
                {C.recording.live}
              </Badge>
              <Text fw={700} fz={28} ff="monospace" role="timer">
                {formatDuration(Math.floor(live.elapsedMs / MS_PER_SECOND))}
              </Text>
              <Badge color={live.unsent > 0 ? 'warn' : 'ok'} variant="light" tt="none">
                {live.unsent > 0 ? C.recording.unsent(live.unsent) : C.recording.allSent}
              </Badge>
            </Group>
            <Text size="sm" c="dimmed">
              {C.recording.keepOpen}
            </Text>
            {!live.wakeLockOk && <Warn>{C.wakeLock.unsupported}</Warn>}
            {live.wasHidden && <Warn>{C.wakeLock.hidden}</Warn>}
            <Group gap="xs" wrap="wrap">
              <Button leftSection={<FiSquare size="1.25em" aria-hidden />} onClick={askStop}>
                {C.recording.stop}
              </Button>
              {discardButton()}
            </Group>
          </>
        );
      case 'sending':
        return (
          <Group gap="xs" wrap="nowrap" align="flex-start" aria-live="polite">
            <Loader size="1.25em" />
            <Stack gap={2} miw={0}>
              <Text size="sm" fw={600}>
                {C.sending.title}
              </Text>
              <Text size="sm" c="dimmed">
                {C.sending.body(live.unsent)}
              </Text>
            </Stack>
          </Group>
        );
      case 'resume':
      case 'halted':
        return (
          <>
            <Alert color="warn" title={phase.kind === 'resume' ? C.resume.title : C.failedTitle}>
              <Text size="sm">
                {phase.kind === 'resume'
                  ? C.resume.body(phase.leftovers)
                  : `${C.sending.halted} ${phase.message}`}
              </Text>
            </Alert>
            <Group gap="xs" wrap="wrap">
              <Button
                leftSection={<FiSend size="1.25em" aria-hidden />}
                onClick={() => live.sendRest()}
              >
                {phase.kind === 'resume' ? C.resume.send : C.sending.retry}
              </Button>
              {phase.kind === 'halted' && (
                <Button variant="default" onClick={askSkipRefused}>
                  {C.skipRefused.button}
                </Button>
              )}
              {discardButton()}
            </Group>
          </>
        );
      case 'orphan':
        return (
          <>
            <Warn>{C.orphan}</Warn>
            <Group gap="xs" wrap="wrap">
              <Button leftSection={<FiSend size="1.25em" aria-hidden />} onClick={askFinishOrphan}>
                {C.orphanFinish.button}
              </Button>
              {discardButton(phase.sourceId)}
            </Group>
          </>
        );
      case 'gaps':
        return (
          <>
            <Alert color="warn" title={C.gaps.title}>
              <Text size="sm">
                {C.gaps.body(phase.missing.pieces.length, phase.missing.parts.length)}
              </Text>
            </Alert>
            <Group gap="xs" wrap="wrap">
              <Button onClick={askAcceptGaps}>{C.gaps.finish}</Button>
              {discardButton()}
            </Group>
          </>
        );
      case 'processing':
        return (
          <>
            {live.maxReached && <Warn>{C.recording.maxReached}</Warn>}
            <Alert color="ok" title={C.processing.title}>
              <Text size="sm">{C.processing.body}</Text>
            </Alert>
            <Group>
              <Button variant="default" onClick={onClose}>
                {C.close}
              </Button>
            </Group>
          </>
        );
      case 'failed':
        return (
          <>
            <Alert
              color="danger"
              title={C.failedTitle}
              icon={<FiAlertTriangle size="1.25em" aria-hidden />}
            >
              <Text size="sm">{phase.message}</Text>
            </Alert>
            <Group gap="xs" wrap="wrap">
              <Button
                variant="light"
                onClick={() => (phase.resumable ? live.sendRest() : live.reset())}
              >
                {C.permission.retry}
              </Button>
              {phase.resumable && discardButton()}
            </Group>
          </>
        );
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={locked ? () => undefined : onClose}
      title={C.title}
      fullScreen={mobile}
      withCloseButton={!locked}
      closeOnEscape={!locked}
      closeOnClickOutside={!locked}
    >
      <Stack gap="sm">{body()}</Stack>
    </Modal>
  );
}
