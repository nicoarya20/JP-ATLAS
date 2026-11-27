/** Full activity history of a project (H-B12): a kind filter, a table on desktop, cards on phones, keyset "Muat lebih banyak". */
import { Box, Button, Chip, Group, Paper, Stack, Table, Text, Title } from '@mantine/core';
import type { ActivityItemDto } from '@server/project/project-activity.dto';
import { FiActivity } from 'react-icons/fi';
import { DateText } from '~/components/ui/DateText';
import { EmptyState } from '~/components/ui/EmptyState';
import { MemberAvatar } from '~/components/ui/MemberAvatar';
import { HISTORY_COPY } from './history.copy';
import { HISTORY_SLUGS, type HistorySlug, historyHref } from './history-kind';

const actorOf = (item: ActivityItemDto) => item.actorName ?? HISTORY_COPY.unknownActor;

function HistoryTable({ items }: { items: readonly ActivityItemDto[] }) {
  return (
    <Box style={{ overflowX: 'auto' }} visibleFrom="sm">
      <Table verticalSpacing="sm">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{HISTORY_COPY.colWhat}</Table.Th>
            <Table.Th>{HISTORY_COPY.colWho}</Table.Th>
            <Table.Th>{HISTORY_COPY.colWhen}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {items.map((item) => (
            <Table.Tr key={item.id}>
              <Table.Td>
                <Text size="sm">{item.text}</Text>
              </Table.Td>
              <Table.Td>
                <Group gap="xs" wrap="nowrap">
                  <MemberAvatar name={actorOf(item)} />
                  <Text size="sm">{actorOf(item)}</Text>
                </Group>
              </Table.Td>
              <Table.Td style={{ whiteSpace: 'nowrap' }}>
                <DateText value={item.createdAt} mode="datetime" />
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

function HistoryCards({ items }: { items: readonly ActivityItemDto[] }) {
  return (
    <Stack gap="xs" hiddenFrom="sm" role="list">
      {items.map((item) => (
        <Paper key={item.id} withBorder p="sm" role="listitem">
          <Group gap="sm" wrap="nowrap" align="flex-start">
            <MemberAvatar name={actorOf(item)} />
            <Stack gap={4} miw={0} flex={1}>
              <Text size="sm">{item.text}</Text>
              <DateText value={item.createdAt} mode="datetime" />
            </Stack>
          </Group>
        </Paper>
      ))}
    </Stack>
  );
}

type Props = {
  projectId: string;
  slug: HistorySlug;
  onSlug: (slug: HistorySlug) => void;
  items: readonly ActivityItemDto[];
  hasMore: boolean;
  loadingMore: boolean;
  failed: boolean;
  onMore: () => void;
};

/** The page body without the query, so tests can render every state. */
export function ActivityHistory(props: Props) {
  const { projectId, slug, onSlug, items, hasMore, loadingMore, failed, onMore } = props;
  const filtered = slug !== 'semua';
  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
        <Stack gap={2}>
          <Title order={2} size="h3">
            {HISTORY_COPY.title}
          </Title>
          <Text size="sm" c="dimmed">
            {HISTORY_COPY.description}
          </Text>
        </Stack>
        <Chip.Group multiple={false} value={slug} onChange={(v) => onSlug(v as HistorySlug)}>
          <Group gap="xs" wrap="wrap" role="group" aria-label={HISTORY_COPY.filterLabel}>
            {HISTORY_SLUGS.map((s) => (
              <Chip key={s} value={s}>
                {HISTORY_COPY.kinds[s]}
              </Chip>
            ))}
          </Group>
        </Chip.Group>
      </Group>
      {items.length === 0 ? (
        <EmptyState
          icon={FiActivity}
          title={filtered ? HISTORY_COPY.emptyFiltered : HISTORY_COPY.empty}
          description={filtered ? HISTORY_COPY.emptyFilteredHint : HISTORY_COPY.emptyHint}
          action={
            filtered ? { label: HISTORY_COPY.showAll, to: historyHref(projectId) } : undefined
          }
        />
      ) : (
        <>
          <HistoryTable items={items} />
          <HistoryCards items={items} />
        </>
      )}
      {failed && (
        <Text size="sm" c="danger">
          {HISTORY_COPY.failed}
        </Text>
      )}
      {(hasMore || failed) && (
        <Button variant="default" onClick={onMore} loading={loadingMore}>
          {failed ? HISTORY_COPY.retry : HISTORY_COPY.more}
        </Button>
      )}
    </Stack>
  );
}
