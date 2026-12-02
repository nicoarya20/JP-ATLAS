/**
 * Screen ⑦ on the event detail once the outcomes are confirmed (05-events #10): "Dikonfirmasi · N
 * tugas", the tasks created from the meeting as "#nomor judul" with their status (each a link to
 * the task; a guest outside the project sees the count only), then the Keputusan / Informasi / Pertanyaan of the meeting. `OutcomeDigest` is the same
 * read-only digest the review screen folds into "Ringkasan rapat ▾".
 */
import { Anchor, Badge, Group, List, Paper, Stack, Text, Title } from '@mantine/core';
import { FiCheckCircle } from 'react-icons/fi';
import { Link } from 'react-router';
import { StatusBadge } from '~/components/pm/StatusBadge';
import { WRAP_ANYWHERE } from '~/components/pm/text-wrap';
import { useT } from '~/i18n';
import type { CreatedTaskRef, OutcomesView } from '~/lib/events-outcomes-api';
import { groupOutcomes, type OutcomeGroups, SUMMARY_KINDS } from './event-outcomes.view';

/** Keputusan, Informasi, Pertanyaan: each kind with items, as a short list; nothing → one line. */
export function OutcomeDigest({ summary }: { summary: OutcomeGroups['summary'] }) {
  const C = useT('eventOutcomes').outcomes;
  const KIND_COPY = useT('eventOutcomes').kind;
  const kinds = SUMMARY_KINDS.filter((k) => summary[k].length > 0);
  if (kinds.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        {C.summaryEmpty}
      </Text>
    );
  }
  return (
    <Stack gap="sm">
      {kinds.map((kind) => (
        <Stack key={kind} gap={4}>
          <Text size="sm" fw={700}>
            {KIND_COPY[kind]}
          </Text>
          <List size="sm" spacing={4}>
            {summary[kind].map((item) => (
              <List.Item key={item.id} style={WRAP_ANYWHERE}>
                {item.text}
              </List.Item>
            ))}
          </List>
        </Stack>
      ))}
    </Stack>
  );
}

function CreatedTasks({ tasks, count }: { tasks: CreatedTaskRef[]; count: number }) {
  const C = useT('eventOutcomes').outcomes;
  if (tasks.length === 0) {
    // A guest from outside the project gets the count only (`createdTasks` is `[]` for them).
    return (
      <Text size="sm" c="dimmed">
        {count > 0 ? C.createdHidden : C.noCreated}
      </Text>
    );
  }
  return (
    <Stack gap="xs">
      {tasks.map((t) => (
        <Group key={t.id} gap="xs" wrap="wrap" justify="space-between">
          <Anchor
            component={Link}
            to={`/app/tasks/${t.number}`}
            fw={600}
            miw={0}
            style={WRAP_ANYWHERE}
          >
            {C.taskRef(t.number, t.title)}
          </Anchor>
          <StatusBadge status={t.status} />
        </Group>
      ))}
    </Stack>
  );
}

type SummaryView = Pick<OutcomesView, 'items' | 'createdTasks' | 'createdTaskCount'>;

export function OutcomesSummary({ view }: { view: SummaryView }) {
  const C = useT('eventOutcomes').outcomes;
  const { summary } = groupOutcomes(view.items);
  return (
    <Paper withBorder p={{ base: 'sm', md: 'md' }}>
      <Stack gap="sm">
        <Group gap="xs" wrap="wrap" justify="space-between">
          <Title order={3}>{C.resultTitle}</Title>
          <Badge
            variant="light"
            color="ok"
            tt="none"
            leftSection={<FiCheckCircle size="1.25em" aria-hidden />}
          >
            {C.confirmedBadge(view.createdTaskCount)}
          </Badge>
        </Group>
        <Stack gap={4}>
          <Text size="sm" fw={700}>
            {C.createdTitle}
          </Text>
          <CreatedTasks tasks={view.createdTasks} count={view.createdTaskCount} />
        </Stack>
        <OutcomeDigest summary={summary} />
      </Stack>
    </Paper>
  );
}
