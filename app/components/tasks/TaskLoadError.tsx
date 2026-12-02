/** A task list that could not load, or load its next page: what went wrong in plain words and a retry button. */
import { Alert, Button, Stack, Text } from '@mantine/core';
import { useLocale } from '~/i18n';
import { taskErrorMessage } from '~/lib/tasks-api';
import { useTaskCopy } from './task-copy';

type Props = {
  error: unknown;
  onRetry: () => void;
  /** Heading; defaults to "Daftar tugas gagal dimuat." */
  title?: string;
  retrying?: boolean;
};

export function TaskLoadError({ error, onRetry, title, retrying }: Props) {
  const { LIST_COPY } = useTaskCopy();
  const locale = useLocale();

  return (
    <Alert color="danger" title={title ?? LIST_COPY.loadFailed}>
      <Stack gap="xs" align="flex-start">
        <Text size="sm">{taskErrorMessage(error, locale)}</Text>
        <Button variant="light" loading={retrying} onClick={onRetry}>
          {LIST_COPY.retry}
        </Button>
      </Stack>
    </Alert>
  );
}
