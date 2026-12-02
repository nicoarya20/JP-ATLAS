/**
 * One task of "Tugas yang akan dibuat" (05-events ⑥ #9 #18): title, for whom (or "Belum ada
 * penerima"), due date (or "Isi dulu"), a warning when it is already past, and Ubah / Abaikan. An
 * empty assignee or due date does not block "Buat N tugas" (user decision); it is only marked.
 */
import { Badge, Button, Group, Paper, Stack, Text } from '@mantine/core';
import { FiAlertTriangle, FiCalendar, FiEdit2, FiTrash2, FiUser } from 'react-icons/fi';
import { WRAP_ANYWHERE } from '~/components/pm/text-wrap';
import { longDate } from '~/components/tasks/task-draft';
import { useLocale, useT } from '~/i18n';
import type { OutcomeView } from '~/lib/events-outcomes-api';

type Props = {
  item: OutcomeView;
  /** The viewer may only read: no Ubah / Abaikan. */
  readOnly: boolean;
  /** This card's request is running. */
  busy: boolean;
  /** Another request runs: the buttons wait. */
  locked: boolean;
  /** The server refused to make this card a task, and why. */
  refusal: string | null;
  onEdit: () => void;
  onDiscard: () => void;
};

function FillFirst() {
  const C = useT('eventOutcomes').outcomes;
  return (
    <Badge variant="light" color="warn" tt="none">
      {C.fillFirst}
    </Badge>
  );
}

export function OutcomeCard({ item, readOnly, busy, locked, refusal, onEdit, onDiscard }: Props) {
  const C = useT('eventOutcomes').outcomes;
  const locale = useLocale();
  return (
    <Paper
      withBorder
      p="sm"
      data-outcome-id={item.id}
      data-refused={refusal ? 'true' : undefined}
      style={refusal ? { borderColor: 'var(--mantine-color-danger-filled)' } : undefined}
    >
      <Stack gap={6}>
        <Text fw={700} style={WRAP_ANYWHERE}>
          {item.text}
        </Text>
        <Group gap="xs" wrap="wrap">
          <FiUser size="1.25em" aria-hidden />
          {item.assignee ? (
            <Text size="sm">{C.forWhom(item.assignee.name)}</Text>
          ) : (
            <>
              <Text size="sm" c="dimmed">
                {C.noAssignee}
              </Text>
              <FillFirst />
            </>
          )}
          {!item.assignee && item.assigneeHeard && (
            <Text size="xs" c="dimmed">
              {C.heard(item.assigneeHeard)}
            </Text>
          )}
        </Group>
        <Group gap="xs" wrap="wrap">
          <FiCalendar size="1.25em" aria-hidden />
          {item.dueDate ? (
            <Text size="sm">{C.dueLabel(longDate(item.dueDate, locale))}</Text>
          ) : (
            <>
              <Text size="sm" c="dimmed">
                {C.noDue}
              </Text>
              <FillFirst />
            </>
          )}
        </Group>
        {item.dueWarning === 'past' && (
          <Group gap={6} wrap="nowrap" c="warn.8">
            <FiAlertTriangle size="1.25em" aria-hidden />
            <Text size="sm" c="inherit">
              {C.pastDue}
            </Text>
          </Group>
        )}
        {refusal && (
          <Text size="sm" c="danger" role="alert">
            {refusal}
          </Text>
        )}
        {!readOnly && (
          <Group gap="xs" wrap="wrap" justify="flex-end">
            <Button
              variant="default"
              leftSection={<FiEdit2 size="1.25em" aria-hidden />}
              disabled={locked || busy}
              onClick={onEdit}
            >
              {C.edit}
            </Button>
            <Button
              variant="subtle"
              color="danger"
              leftSection={<FiTrash2 size="1.25em" aria-hidden />}
              loading={busy}
              disabled={locked}
              onClick={onDiscard}
            >
              {C.discard}
            </Button>
          </Group>
        )}
      </Stack>
    </Paper>
  );
}
