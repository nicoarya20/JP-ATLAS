/**
 * "Rekam rapat" dialog (full screen on a phone): consent → microphone → recording (clock, unsent
 * badge, pause, "Selesai merekam" and "Batalkan" behind T2 dialogs) → sending the rest → processing.
 * It is the view of the tab's one recording (`RecordAnywhere`): closing it while recording only
 * minimizes it to the dock; only the microphone permission step cannot be closed.
 */
import { Alert, Badge, Button, Checkbox, Group, Loader, Modal, Stack, Text } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { useEffect, useState } from 'react';
import {
  FiAlertTriangle,
  FiMic,
  FiMinimize2,
  FiPause,
  FiPlay,
  FiSend,
  FiSquare,
  FiTrash2,
} from 'react-icons/fi';
import { liveConfirms } from '~/components/recording/live-recording.confirms';
import { useRecordAnywhere } from '~/components/recording/record-anywhere.context';
import { useT } from '~/i18n';
import { formatDuration } from './event-recordings.logic';

const MS_PER_SECOND = 1000;

function Warn({ children }: { children: string }) {
  return (
    <Alert color="warn" icon={<FiAlertTriangle size="1.25em" aria-hidden />}>
      <Text size="sm">{children}</Text>
    </Alert>
  );
}

export function LiveRecordingModal() {
  const C = useT('eventRecordingLive');
  const mobile = useMediaQuery('(max-width: 48em)');
  const rec = useRecordAnywhere();
  const live = rec.controller;
  const { phase, target, unsent, discarding, maxReached, haltedLive } = rec.snapshot;
  const opened = rec.dialogOpen;
  const [consent, setConsent] = useState(false);
  const locked = phase.kind === 'asking';
  const ask = liveConfirms(C, live);

  // Each opening asks for the tick again, as the upload dialog does.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `opened` is the trigger, not a value read inside.
  useEffect(() => setConsent(false), [opened]);

  const discardButton = (sourceId?: string) => (
    <Button
      variant="subtle"
      color="danger"
      leftSection={<FiTrash2 size="1.25em" aria-hidden />}
      loading={discarding}
      onClick={() => ask.discard(sourceId)}
    >
      {phase.kind === 'recording' || phase.kind === 'paused'
        ? C.recording.cancel
        : C.resume.discard}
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
                onClick={() => target && void live.start(target)}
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
                <Button variant="light" onClick={() => target && void live.start(target)}>
                  {C.permission.retry}
                </Button>
              </Group>
            )}
          </>
        );
      case 'recording':
      case 'paused':
        return (
          <>
            <Group gap="sm" wrap="wrap" aria-live="polite">
              <Badge
                color={phase.kind === 'paused' ? 'warn' : 'danger'}
                variant="light"
                tt="none"
                leftSection={<FiMic size="1.25em" aria-hidden />}
              >
                {phase.kind === 'paused' ? C.recording.paused : C.recording.live}
              </Badge>
              <Text fw={700} fz={28} ff="monospace" role="timer">
                {formatDuration(Math.floor(rec.elapsedMs / MS_PER_SECOND))}
              </Text>
              <Badge color={unsent > 0 ? 'warn' : 'ok'} variant="light" tt="none">
                {unsent > 0 ? C.recording.unsent(unsent) : C.recording.allSent}
              </Badge>
            </Group>
            <Text size="sm" c="dimmed">
              {C.recording.keepTab}
            </Text>
            {haltedLive && <Warn>{C.sending.halted}</Warn>}
            {!rec.wakeLockOk && <Warn>{C.wakeLock.unsupported}</Warn>}
            {rec.wasHidden && <Warn>{C.wakeLock.hidden}</Warn>}
            <Group gap="xs" wrap="wrap">
              <Button
                variant="default"
                leftSection={
                  phase.kind === 'paused' ? (
                    <FiPlay size="1.25em" aria-hidden />
                  ) : (
                    <FiPause size="1.25em" aria-hidden />
                  )
                }
                onClick={phase.kind === 'paused' ? live.resume : live.pause}
              >
                {phase.kind === 'paused' ? C.recording.resume : C.recording.pause}
              </Button>
              <Button leftSection={<FiSquare size="1.25em" aria-hidden />} onClick={ask.stop}>
                {C.recording.stop}
              </Button>
              {haltedLive && (
                <>
                  <Button variant="default" onClick={live.retryUpload}>
                    {C.sending.retry}
                  </Button>
                  <Button variant="default" onClick={ask.skipRefused}>
                    {C.skipRefused.button}
                  </Button>
                </>
              )}
              <Button
                variant="subtle"
                leftSection={<FiMinimize2 size="1.25em" aria-hidden />}
                onClick={rec.minimize}
              >
                {C.recording.minimize}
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
                {C.sending.body(unsent)}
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
                <Button variant="default" onClick={ask.skipRefused}>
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
              <Button leftSection={<FiSend size="1.25em" aria-hidden />} onClick={ask.finishOrphan}>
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
              <Button onClick={ask.acceptGaps}>{C.gaps.finish}</Button>
              {discardButton()}
            </Group>
          </>
        );
      case 'processing':
        return (
          <>
            {maxReached && <Warn>{C.recording.maxReached}</Warn>}
            <Alert color="ok" title={C.processing.title}>
              <Text size="sm">{C.processing.body}</Text>
            </Alert>
            <Group>
              <Button variant="default" onClick={rec.minimize}>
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
      onClose={locked ? () => undefined : rec.minimize}
      title={
        <Stack gap={0} miw={0}>
          <Text fw={700}>{C.title}</Text>
          {target && (
            <Text size="xs" c="dimmed" truncate>
              {target.title}
            </Text>
          )}
        </Stack>
      }
      fullScreen={mobile}
      withCloseButton={!locked}
      closeOnEscape={!locked}
      closeOnClickOutside={!locked}
    >
      <Stack gap="sm">{body()}</Stack>
    </Modal>
  );
}
