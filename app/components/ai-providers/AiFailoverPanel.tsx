import { Badge, Button, Group, Stack, Text } from '@mantine/core';
import { useInfiniteQuery } from '@tanstack/react-query';
import { FiActivity, FiRefreshCw } from 'react-icons/fi';
import { EmptyState } from '~/components/ui/EmptyState';
import { ResponsiveTable } from '~/components/ui/ResponsiveTable';
import { useTimeFormat } from '~/lib/time-format';
import { FAILOVERS_KEY, type FailoverEvent, fetchFailovers } from './ai-slot.api';

const OUTCOME = {
  recovered: { label: 'Pulih lewat cadangan', color: 'ok' },
  exhausted: { label: 'Semua slot gagal', color: 'danger' },
} as const;

const reason = (e: FailoverEvent) =>
  e.httpStatus ? `${e.failureKind} (HTTP ${e.httpStatus})` : e.failureKind;

/** Recent failover events: table on desktop, cards on mobile, "Muat lagi" for older pages. */
export function AiFailoverPanel() {
  const { dateTime } = useTimeFormat();
  const q = useInfiniteQuery({
    queryKey: FAILOVERS_KEY,
    queryFn: ({ pageParam }) => fetchFailovers(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const badge = (e: FailoverEvent) => (
    <Badge variant="light" color={OUTCOME[e.outcome].color}>
      {OUTCOME[e.outcome].label}
    </Badge>
  );

  return (
    <Stack gap="xs">
      <Group justify="space-between" align="flex-start" wrap="wrap">
        <Text fw={700} size="lg">
          Peristiwa failover
        </Text>
        <Button
          size="xs"
          variant="default"
          leftSection={<FiRefreshCw size="1.25em" aria-hidden />}
          loading={q.isFetching && !q.isFetchingNextPage}
          onClick={() => void q.refetch()}
        >
          Muat ulang
        </Button>
      </Group>
      {q.isError ? (
        <Stack gap="xs" align="flex-start">
          <Text size="sm" c="danger">
            Peristiwa failover gagal dimuat. Coba lagi.
          </Text>
          <Button size="xs" variant="default" onClick={() => void q.refetch()}>
            Coba lagi
          </Button>
        </Stack>
      ) : (
        <ResponsiveTable
          label="Peristiwa failover AI"
          rows={items}
          getRowKey={(e) => e.id}
          empty={
            <EmptyState
              icon={FiActivity}
              title="Belum ada peristiwa failover"
              description="Peristiwa muncul di sini saat slot utama gagal dan permintaan dialihkan."
            />
          }
          columns={[
            {
              key: 't',
              header: 'Waktu',
              cell: (e) => <Text size="sm">{dateTime(e.createdAt)}</Text>,
            },
            {
              key: 'f',
              header: 'Fitur',
              cell: (e) => (
                <Text size="sm" fw={600}>
                  {e.featureLabel}
                </Text>
              ),
            },
            {
              key: 'k',
              header: 'Penyebab',
              hideBelow: 'md',
              cell: (e) => <Text size="sm">{reason(e)}</Text>,
            },
            { key: 'o', header: 'Hasil', cell: badge },
          ]}
          renderCard={(e) => (
            <Stack gap={4}>
              <Group justify="space-between" align="flex-start" wrap="wrap">
                <Text fw={600}>{e.featureLabel}</Text>
                {badge(e)}
              </Group>
              <Text size="xs" c="dimmed">
                {reason(e)}
              </Text>
              <Text size="xs" c="dimmed">
                {dateTime(e.createdAt)}
              </Text>
            </Stack>
          )}
        />
      )}
      {q.hasNextPage && (
        <Group justify="center">
          <Button
            variant="default"
            loading={q.isFetchingNextPage}
            onClick={() => void q.fetchNextPage()}
          >
            Muat lagi
          </Button>
        </Group>
      )}
    </Stack>
  );
}
