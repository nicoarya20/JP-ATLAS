/**
 * "Semua tugas" table (P3 §2 Tugas ②): five columns from `sm` up — Tugas · Status+langkah ·
 * Mengerjakan · Tenggat · Prioritas (K15) — and a card per task below it. The number and the
 * phase ride under the title instead of taking columns of their own (H-C12). The project tab adds
 * Jenis from `md` up (P3 §2 Proyek ⑨, audit P-03); the Tugas page keeps five. No tag or CSV.
 * Paging is the caller's (`TaskListView` puts numbered pages under it).
 */
import { Group, Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { StatusBadge } from '~/components/pm/StatusBadge';
import { DateText } from '~/components/ui/DateText';
import { type ResponsiveColumn, ResponsiveTable } from '~/components/ui/ResponsiveTable';
import { DEFAULT_LOCALE, type Locale, useLocale } from '~/i18n';
import { kindDisplayName } from '~/lib/task-kind-label';
import type { TaskListItem } from '~/lib/tasks-api';
import { NextStepButton } from './NextStepButton';
import { TaskCard } from './TaskCard';
import { TaskBadges, TaskMeta, TaskTitle } from './TaskRow';
import { TaskRowMenu } from './TaskRowMenu';
import { type TaskCopy, taskCopy, useTaskCopy } from './task-copy';

type ListCopy = TaskCopy['LIST_COPY'];

/** The five columns of the table, headed in the language of `list`. */
function buildColumns(list: ListCopy): ResponsiveColumn<TaskListItem>[] {
  return [
    {
      key: 'task',
      header: list.colTask,
      cell: (t) => (
        <Group gap="xs" wrap="nowrap" justify="space-between">
          <Stack gap={4} miw={0}>
            <TaskTitle task={t} />
            <TaskMeta task={t} />
            <Text size="sm" c="dimmed" truncate>
              {t.project.name}
            </Text>
          </Stack>
          <TaskRowMenu task={t} />
        </Group>
      ),
    },
    {
      key: 'status',
      header: list.colStatus,
      cell: (t) => (
        <Group gap="xs" wrap="wrap">
          <StatusBadge status={t.status} />
          <NextStepButton taskRef={String(t.number)} primary={t.primary} />
        </Group>
      ),
    },
    {
      key: 'assignee',
      header: list.colAssignee,
      cell: (t) => <Text size="sm">{t.assignee?.name ?? list.noAssignee}</Text>,
    },
    {
      key: 'due',
      header: list.colDue,
      cell: (t) =>
        t.dueDate ? (
          <DateText
            value={t.dueDate}
            mode="due"
            settled={t.status === 'done' || t.status === 'canceled'}
          />
        ) : (
          <Text size="sm">{list.noDue}</Text>
        ),
    },
    {
      key: 'priority',
      header: list.colPriority,
      // Labels (Terlambat, Mandek, Dibuka lagi) ride with the priority so the table keeps five columns.
      cell: (t) => <TaskBadges task={t} />,
    },
  ];
}

/** The columns of the table; `withKind` is the project tab's, `list` the wording (Indonesian by default). */
export function taskColumns(
  withKind: boolean,
  list: ListCopy = taskCopy('id').LIST_COPY,
  locale: Locale = DEFAULT_LOCALE,
): ResponsiveColumn<TaskListItem>[] {
  const columns = buildColumns(list);
  if (!withKind) return columns;
  // Jenis, after Tugas as in the wireframe; hidden below `md`, where five columns already fill the row.
  const kind: ResponsiveColumn<TaskListItem> = {
    key: 'kind',
    header: list.colKind,
    hideBelow: 'md',
    cell: (t) => <Text size="sm">{kindDisplayName(t.kind, locale)}</Text>,
  };
  const [first, ...rest] = columns;
  return first ? [first, kind, ...rest] : [kind];
}

type Props = {
  rows: TaskListItem[];
  /** Adds the Jenis column from `md` up (project tab). */
  withKind?: boolean;
  /** Shown instead of the table when `rows` is empty. */
  empty: ReactNode;
};

export function TaskTable({ rows, withKind = false, empty }: Props) {
  const { LIST_COPY } = useTaskCopy();
  const locale = useLocale();

  return (
    <ResponsiveTable
      columns={taskColumns(withKind, LIST_COPY, locale)}
      rows={rows}
      getRowKey={(t) => t.id}
      renderCard={(t) => <TaskCard task={t} />}
      empty={empty}
      label={LIST_COPY.tableLabel}
    />
  );
}
