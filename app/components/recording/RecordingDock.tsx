/**
 * Floating mini-player of the live recording: a pill bottom-right on desktop, a 52 px bar at the
 * bottom on a phone. Shown while a session is active and the dialog is closed; the dialog keeps the
 * consent/permission/gap steps, so those only get an "open recording" button here.
 */
import {
  ActionIcon,
  Affix,
  Badge,
  Box,
  Button,
  Group,
  Loader,
  Paper,
  Text,
  Tooltip,
} from '@mantine/core';
import type { ReactNode } from 'react';
import { FiMaximize2, FiPause, FiPlay, FiRefreshCw, FiSkipForward, FiSquare } from 'react-icons/fi';
import { Link } from 'react-router';
import { confirmAction } from '~/components/ui/confirmAction';
import { useT } from '~/i18n';
import { eventNotesHref } from '~/lib/events-outcomes-api';
import { useRecordAnywhere } from './record-anywhere.context';

const BAR_HEIGHT = 52; // px, the phone bar and its spacer
const PILL_OFFSET = 24; // px from the bottom-right corner
const NAME_MAX_WIDTH = 200; // px, desktop event name
const SAFE_BOTTOM = 'env(safe-area-inset-bottom)';
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;

/** `m:ss`, or `h:mm:ss` from the first hour. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / MS_PER_SECOND));
  const s = total % SECONDS_PER_MINUTE;
  const m = Math.floor(total / SECONDS_PER_MINUTE) % MINUTES_PER_HOUR;
  const h = Math.floor(total / (SECONDS_PER_MINUTE * MINUTES_PER_HOUR));
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

export function RecordingDock() {
  const rec = useRecordAnywhere();
  const C = useT('eventRecordingLive');
  const { snapshot: snap, controller } = rec;
  const target = snap.target;
  if (!rec.active || rec.dialogOpen || !target) return null;

  const kind = snap.phase.kind;
  const live = kind === 'recording' || kind === 'paused';
  const paused = kind === 'paused';
  const sending = kind === 'sending';
  const halted = kind === 'halted' || snap.haltedLive;

  const askStop = () =>
    confirmAction({
      title: C.stopConfirm.title,
      body: C.stopConfirm.body,
      confirmLabel: C.stopConfirm.confirm,
      onConfirm: controller.stop,
    });
  const askSkip = () =>
    confirmAction({
      title: C.skipRefused.title,
      body: C.skipRefused.body,
      confirmLabel: C.skipRefused.confirm,
      onConfirm: () => void controller.skipRefused(),
    });

  const status = paused ? C.recording.paused : C.recording.live;
  const dot = (
    <Box
      aria-hidden
      w={10}
      h={10}
      bg={paused ? 'dimmed' : 'red'}
      style={{ borderRadius: '50%', flexShrink: 0 }}
    />
  );
  const clock = (
    <Text ff="monospace" size="sm" fw={600} style={{ flexShrink: 0 }}>
      {formatClock(rec.elapsedMs)}
    </Text>
  );
  const unsentBadge = (
    <Badge color={snap.unsent > 0 ? 'warn' : 'ok'} variant="light" tt="none">
      {snap.unsent > 0 ? C.recording.unsent(snap.unsent) : C.recording.allSent}
    </Badge>
  );
  const icon = (label: string, onClick: () => void, node: ReactNode, color?: string) => (
    <Tooltip label={label} withinPortal>
      <ActionIcon
        variant="subtle"
        color={color}
        aria-label={label}
        onClick={onClick}
        style={{ flexShrink: 0 }}
      >
        {node}
      </ActionIcon>
    </Tooltip>
  );
  const pauseBtn = live
    ? paused
      ? icon(C.recording.resume, controller.resume, <FiPlay size="1.25em" />)
      : icon(C.recording.pause, controller.pause, <FiPause size="1.25em" />)
    : null;
  const stopBtn = live ? icon(C.recording.stop, askStop, <FiSquare size="1.25em" />, 'red') : null;
  const expandBtn = icon(C.dock.expand, rec.expand, <FiMaximize2 size="1.25em" />);
  const sendingLine = sending ? (
    <Group gap={6} wrap="nowrap" role="status">
      <Loader size="xs" />
      <Text size="sm">{C.dock.sending}</Text>
    </Group>
  ) : null;
  const skipBtn = halted
    ? icon(C.dock.skip, askSkip, <FiSkipForward size="1.25em" />, 'orange')
    : null;
  // Recording on: the queue only tries again. Recording over: the rest is sent and finished.
  const retry = () => (snap.haltedLive ? controller.retryUpload() : controller.sendRest());
  const retryBtn = halted ? icon(C.sending.retry, retry, <FiRefreshCw size="1.25em" />) : null;
  const nameText = halted ? C.dock.halted : target.title;
  const name = (
    <Text
      size="sm"
      truncate
      c={halted ? 'warn' : undefined}
      role={halted ? 'alert' : undefined}
      style={{ minWidth: 0, flex: 1 }}
      title={nameText}
    >
      {nameText}
    </Text>
  );

  return (
    <>
      <Affix position={{ bottom: PILL_OFFSET, right: PILL_OFFSET }} visibleFrom="sm" zIndex={150}>
        <Paper
          withBorder
          shadow="md"
          radius="xl"
          px="md"
          py="xs"
          role="region"
          aria-label={C.dock.label}
        >
          <Group gap="sm" wrap="wrap" justify="flex-end">
            {dot}
            <Text size="sm" fw={600}>
              {status}
            </Text>
            <Text size="sm" truncate maw={NAME_MAX_WIDTH} title={target.title}>
              {target.title}
            </Text>
            {clock}
            {unsentBadge}
            {sendingLine}
            {halted && (
              <Text size="xs" c="warn" role="alert">
                {C.dock.halted}
              </Text>
            )}
            {skipBtn}
            {halted && (
              <Button size="compact-xs" variant="light" onClick={retry}>
                {C.sending.retry}
              </Button>
            )}
            {pauseBtn}
            {stopBtn}
            <Text
              component={Link}
              to={eventNotesHref(target.eventId)}
              size="sm"
              c="atlas"
              style={{ flexShrink: 0 }}
            >
              {C.dock.openNotes}
            </Text>
            {expandBtn}
          </Group>
        </Paper>
      </Affix>
      <Affix position={{ bottom: 0, left: 0, right: 0 }} hiddenFrom="sm" zIndex={150}>
        <Paper
          withBorder
          radius={0}
          px="sm"
          h={`calc(${BAR_HEIGHT}px + ${SAFE_BOTTOM})`}
          pb={SAFE_BOTTOM}
          role="region"
          aria-label={C.dock.label}
        >
          <Group h={BAR_HEIGHT} gap="xs" wrap="nowrap">
            {dot}
            {clock}
            {sendingLine ?? (
              <Box
                aria-label={snap.unsent > 0 ? C.recording.unsent(snap.unsent) : C.recording.allSent}
                w={8}
                h={8}
                bg={snap.unsent > 0 ? 'warn' : 'ok'}
                style={{ borderRadius: '50%', flexShrink: 0 }}
              />
            )}
            {name}
            {skipBtn}
            {retryBtn}
            {pauseBtn}
            {stopBtn}
            {expandBtn}
          </Group>
        </Paper>
      </Affix>
      <Box hiddenFrom="sm" h={`calc(${BAR_HEIGHT}px + ${SAFE_BOTTOM})`} aria-hidden />
    </>
  );
}
