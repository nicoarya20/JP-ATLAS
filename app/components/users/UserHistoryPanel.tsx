/**
 * Per-person account history in the user drawer (P11 AD-16): who approved, re-roled, blocked,
 * deactivated or signed this person out, newest first. Same rows and masked emails as
 * `/dashboard/activity`; a stacked list fits the side drawer at every width.
 */
import { Alert, Button, Group, Loader, Paper, Stack, Text } from '@mantine/core';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FiAlertCircle, FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { useTimeFormat } from '~/lib/time-format';
import { ActionBadge, ActorCell } from '../admin/activity/ActivityCells';
import { LIFECYCLE_COPY as COPY, fetchUserHistory, userHistoryKey } from './user-lifecycle';

export function UserHistoryPanel({ userId }: { userId: string }) {
  const { dateTime } = useTimeFormat();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: userHistoryKey(userId, page),
    queryFn: () => fetchUserHistory(userId, page),
    placeholderData: keepPreviousData,
  });
  if (q.isPending) return <Loader size="sm" aria-label={COPY.historyTitle} />;
  if (q.isError)
    return (
      <Alert color="danger" icon={<FiAlertCircle size="1.25em" aria-hidden />}>
        <Group justify="space-between" gap="xs" wrap="wrap">
          <Text size="sm">{COPY.historyFailed}</Text>
          <Button variant="light" onClick={() => q.refetch()} loading={q.isFetching}>
            {COPY.historyRetry}
          </Button>
        </Group>
      </Alert>
    );
  const { rows, total, limit } = q.data;
  if (total === 0)
    return (
      <Text size="sm" c="dimmed">
        {COPY.historyEmpty}
      </Text>
    );
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <Stack gap="xs" aria-busy={q.isFetching}>
      {rows.map((r) => (
        <Paper key={r.id} withBorder p="sm" radius="md">
          <Stack gap={6}>
            <Group justify="space-between" gap="xs" wrap="wrap">
              <ActionBadge action={r.action} size="xs" />
              <Text size="xs" c="dimmed">
                {dateTime(r.createdAt)}
              </Text>
            </Group>
            <Text size="sm" style={{ wordBreak: 'break-word' }}>
              {r.summary}
            </Text>
            <ActorCell row={r} />
          </Stack>
        </Paper>
      ))}
      {pages > 1 && (
        <Group justify="space-between" gap="xs" wrap="wrap">
          <Button
            variant="default"
            leftSection={<FiChevronLeft size="1.25em" aria-hidden />}
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            {COPY.historyPrev}
          </Button>
          <Text size="xs" c="dimmed">
            {COPY.historyPage(page, pages)}
          </Text>
          <Button
            variant="default"
            rightSection={<FiChevronRight size="1.25em" aria-hidden />}
            disabled={page >= pages}
            onClick={() => setPage((p) => p + 1)}
          >
            {COPY.historyNext}
          </Button>
        </Group>
      )}
    </Stack>
  );
}
