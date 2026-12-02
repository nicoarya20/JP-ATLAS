import { Alert, Button, Group, Stack, Text, Textarea, Tooltip } from '@mantine/core';
import { ASSISTANT_MAX_TEXT } from '@server/assistant/assistant.dto';
import { useState } from 'react';
import { FiSend, FiSquare } from 'react-icons/fi';
import { useT } from '~/i18n';
import type { ChatError } from './use-assistant-chat';

type Props = {
  streaming: boolean;
  /** Why sending is blocked (assistant off, quota used up), or null when allowed. */
  blockedReason: string | null;
  error: ChatError | null;
  onSend: (text: string) => void;
  onStop: () => void;
  onRetry: () => void;
};

/** Message input with counter, Enter-to-send, stop button while streaming, and a retryable error. */
export function Composer({ streaming, blockedReason, error, onSend, onStop, onRetry }: Props) {
  const L = useT('assistant');
  const [text, setText] = useState('');
  const trimmed = text.trim();
  const reason = blockedReason ?? (streaming ? L.reasonStreaming : trimmed ? null : L.reasonEmpty);

  function submit() {
    if (reason) return;
    onSend(trimmed);
    setText('');
  }

  return (
    <Stack gap="xs">
      {error && error.code !== 'AI_QUOTA_EXCEEDED' && (
        <Alert color="red" variant="light">
          <Group justify="space-between" wrap="wrap" gap="xs">
            <Text size="sm">{error.message}</Text>
            <Button size="xs" variant="light" color="red" onClick={onRetry} loading={streaming}>
              {L.retry}
            </Button>
          </Group>
        </Alert>
      )}
      <Textarea
        autosize
        minRows={2}
        maxRows={6}
        maxLength={ASSISTANT_MAX_TEXT}
        placeholder={L.placeholder}
        aria-label={L.placeholder}
        value={text}
        disabled={blockedReason !== null}
        onChange={(e) => setText(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <Group justify="space-between" wrap="nowrap" miw={0}>
        <Text size="xs" c="dimmed">
          {text.length}/{ASSISTANT_MAX_TEXT}
        </Text>
        {streaming ? (
          <Button
            color="gray"
            variant="light"
            leftSection={<FiSquare size="1.25em" />}
            onClick={onStop}
          >
            {L.stop}
          </Button>
        ) : (
          <Tooltip label={reason} disabled={!reason}>
            <Button
              leftSection={<FiSend size="1.25em" />}
              disabled={reason !== null}
              onClick={submit}
            >
              {L.send}
            </Button>
          </Tooltip>
        )}
      </Group>
    </Stack>
  );
}
