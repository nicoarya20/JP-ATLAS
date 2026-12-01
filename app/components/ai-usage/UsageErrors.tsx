import { Alert, Badge, Button, Group, Stack, Text } from '@mantine/core';
import { useInfiniteQuery } from '@tanstack/react-query';
import { FiAlertCircle, FiCheckCircle } from 'react-icons/fi';
import { TruncatedText } from '~/components/logs/TruncatedText';
import { DateText } from '~/components/ui/DateText';
import { EmptyState } from '~/components/ui/EmptyState';
import { ResponsiveTable } from '~/components/ui/ResponsiveTable';
import { SectionCard } from '~/components/ui/SectionCard';
import { AI_USAGE_ERRORS_KEY, fetchUsageErrors, type UsageErrorItem } from '~/lib/ai-usage-api';
import { describeApiError } from '~/lib/http';

const kind = (r: UsageErrorItem) => r.failureKind ?? 'tidak diketahui';
const status = (r: UsageErrorItem) => (r.httpStatus ? `HTTP ${r.httpStatus}` : '—');

/** Recent failed AI calls with a cursor-based "Muat lagi" button. */
export function UsageErrors() {
  const q = useInfiniteQuery({
    queryKey: AI_USAGE_ERRORS_KEY,
    queryFn: ({ pageParam }) => fetchUsageErrors(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <SectionCard title="Galat terbaru" subtitle="Panggilan AI yang gagal, terbaru di atas">
      {q.isError && (
        <Alert
          color="danger"
          icon={<FiAlertCircle size="1.25em" aria-hidden />}
          title="Gagal memuat galat"
        >
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{describeApiError(q.error)}</Text>
            <Button
              size="xs"
              variant="default"
              loading={q.isFetching}
              onClick={() => void q.refetch()}
            >
              Coba lagi
            </Button>
          </Stack>
        </Alert>
      )}
      {!q.isError && !q.isPending && (
        <ResponsiveTable
          label="Galat AI terbaru"
          rows={rows}
          getRowKey={(r) => r.id}
          empty={
            <EmptyState
              icon={FiCheckCircle}
              title="Tidak ada galat"
              description="Belum ada panggilan AI yang gagal."
            />
          }
          columns={[
            {
              key: 'at',
              header: 'Waktu',
              cell: (r) => <DateText value={r.createdAt} mode="datetime" />,
            },
            { key: 'feature', header: 'Fitur', cell: (r) => r.feature },
            {
              key: 'model',
              header: 'Model',
              hideBelow: 'md',
              cell: (r) => <TruncatedText>{r.model}</TruncatedText>,
            },
            { key: 'kind', header: 'Jenis', cell: (r) => <Badge color="danger">{kind(r)}</Badge> },
            { key: 'status', header: 'Status', hideBelow: 'md', cell: status },
            {
              key: 'try',
              header: 'Percobaan',
              align: 'right',
              hideBelow: 'md',
              cell: (r) => r.attempt,
            },
          ]}
          renderCard={(r) => (
            <Stack gap={4}>
              <Group justify="space-between" wrap="nowrap" gap="xs">
                <Text fw={600} truncate miw={0}>
                  {r.feature}
                </Text>
                <Badge color="danger" flex="0 0 auto">
                  {kind(r)}
                </Badge>
              </Group>
              <Text size="xs" c="dimmed">
                <DateText value={r.createdAt} mode="datetime" /> · {r.model} · {status(r)}
              </Text>
              <Text size="xs" c="dimmed">
                Percobaan ke-{r.attempt} · {r.latencyMs} ms · {r.source}
              </Text>
            </Stack>
          )}
        />
      )}
      {q.hasNextPage && (
        <Button
          variant="default"
          loading={q.isFetchingNextPage}
          onClick={() => void q.fetchNextPage()}
        >
          Muat lagi
        </Button>
      )}
    </SectionCard>
  );
}
