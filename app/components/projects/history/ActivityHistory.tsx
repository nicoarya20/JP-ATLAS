/** Full activity history of a project (H-B12): a kind filter, a table on desktop, cards on phones, keyset "Muat lebih banyak". */
import { Anchor, Button, Chip, Group, Stack, Text, Title } from '@mantine/core';
import type { ActivityItemDto } from '@server/project/project-activity.dto';
import { FiActivity } from 'react-icons/fi';
import { Link } from 'react-router';
import { DateText } from '~/components/ui/DateText';
import { EmptyState } from '~/components/ui/EmptyState';
import { MemberAvatar } from '~/components/ui/MemberAvatar';
import { type ResponsiveColumn, ResponsiveTable } from '~/components/ui/ResponsiveTable';
import { type NamespaceMessages, useT } from '~/i18n';

type HistoryCopy = NamespaceMessages<'projectParts'>['history'];

import { HISTORY_SLUGS, type HistorySlug, historyHref } from './history-kind';

const actorOf = (item: ActivityItemDto, unknown: string) => item.actorName ?? unknown;

/** The sentence; a task row (H-I3) links to its task, which re-checks access on open. */
function What({ item }: { item: ActivityItemDto }) {
  const { history: HISTORY_COPY } = useT('projectParts');
  if (item.source !== 'task' || item.taskNumber === null) return <Text size="sm">{item.text}</Text>;
  return (
    <Anchor
      component={Link}
      to={`/app/tasks/${item.taskNumber}`}
      size="sm"
      c="inherit"
      aria-label={`${item.text}. ${HISTORY_COPY.openTask(item.taskNumber)}`}
    >
      {item.text}
    </Anchor>
  );
}

function columnsOf(HISTORY_COPY: HistoryCopy): ResponsiveColumn<ActivityItemDto>[] {
  return [
    { key: 'what', header: HISTORY_COPY.colWhat, cell: (item) => <What item={item} /> },
    {
      key: 'who',
      header: HISTORY_COPY.colWho,
      cell: (item) => (
        <Group gap="xs" wrap="nowrap" miw={0}>
          <MemberAvatar name={actorOf(item, HISTORY_COPY.unknownActor)} />
          <Text size="sm" truncate miw={0}>
            {actorOf(item, HISTORY_COPY.unknownActor)}
          </Text>
        </Group>
      ),
    },
    {
      key: 'when',
      header: HISTORY_COPY.colWhen,
      cell: (item) => <DateText value={item.createdAt} mode="datetime" />,
    },
  ];
}

/** Phone layout of one row: who, what, then when. */
function HistoryCard({ item }: { item: ActivityItemDto }) {
  const { history: HISTORY_COPY } = useT('projectParts');
  return (
    <Group gap="sm" wrap="nowrap" align="flex-start">
      <MemberAvatar name={actorOf(item, HISTORY_COPY.unknownActor)} />
      <Stack gap={4} miw={0} flex={1}>
        <What item={item} />
        <DateText value={item.createdAt} mode="datetime" />
      </Stack>
    </Group>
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
  const { history: HISTORY_COPY } = useT('projectParts');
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
      <ResponsiveTable
        columns={columnsOf(HISTORY_COPY)}
        rows={[...items]}
        getRowKey={(item) => item.id}
        renderCard={(item) => <HistoryCard item={item} />}
        label={HISTORY_COPY.title}
        empty={
          <EmptyState
            icon={FiActivity}
            title={filtered ? HISTORY_COPY.emptyFiltered : HISTORY_COPY.empty}
            description={filtered ? HISTORY_COPY.emptyFilteredHint : HISTORY_COPY.emptyHint}
            action={
              filtered ? { label: HISTORY_COPY.showAll, to: historyHref(projectId) } : undefined
            }
          />
        }
      />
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
