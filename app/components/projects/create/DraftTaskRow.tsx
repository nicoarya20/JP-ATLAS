/**
 * One proposed task of a story draft: the title is editable, the task can be removed. Due date,
 * priority and kind are read-only hints; the server saves them unchanged.
 */
import { ActionIcon, Badge, Group, Stack, TextInput } from '@mantine/core';
import { FiX } from 'react-icons/fi';
import type { EditableTask } from './project-draft.flow';
import { useT } from '~/i18n';

function TaskHints({ task }: { task: EditableTask }) {
  if (!task.dueDate && !task.priority && !task.kindName) return null;
  return (
    <Group gap={6} wrap="wrap">
      {[task.dueDate, task.priority, task.kindName].filter(Boolean).map((hint) => (
        <Badge key={hint} size="sm" variant="light" color="gray">
          {hint}
        </Badge>
      ))}
    </Group>
  );
}

type Props = { task: EditableTask; onRename: (title: string) => void; onRemove: () => void };

export function DraftTaskRow({ task, onRename, onRemove }: Props) {
  const { story: COPY } = useT('projectCreate');
  return (
    <Group gap="xs" wrap="nowrap" align="flex-start">
      <Stack gap={4} style={{ minWidth: 0, flex: 1 }}>
        <TextInput value={task.title} onChange={(e) => onRename(e.currentTarget.value)} />
        <TaskHints task={task} />
      </Stack>
      <ActionIcon
        variant="subtle"
        color="danger"
        aria-label={COPY.removeTask}
        onClick={onRemove}
        style={{ flexShrink: 0 }}
      >
        <FiX size="1.25em" aria-hidden />
      </ActionIcon>
    </Group>
  );
}
