/** Failed load of the Events list: one clear sentence and a way to try again. */
import { Alert, Button, Stack } from '@mantine/core';
import { FiAlertCircle } from 'react-icons/fi';
import { useT } from '~/i18n';

type Props = { message: string; retrying: boolean; onRetry: () => void };

export function EventLoadError({ message, retrying, onRetry }: Props) {
  const EVENTS_COPY = useT('events').list;
  return (
    <Alert
      color="red"
      variant="light"
      title={EVENTS_COPY.loadFailed}
      icon={<FiAlertCircle size="1.25em" aria-hidden />}
    >
      <Stack gap="xs" align="flex-start">
        {message}
        <Button size="sm" variant="light" color="red" loading={retrying} onClick={onRetry}>
          {EVENTS_COPY.retry}
        </Button>
      </Stack>
    </Alert>
  );
}
