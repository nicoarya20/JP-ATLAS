/**
 * Rules of the Kanban board (`?tampilan=kanban`): which statuses get a column, and the list query
 * of one column. Pure, so the rules are tested without rendering.
 */
import type { TaskStatus } from '@server/pm/enums';
import { TASK_REVIEW_UI_ENABLED } from '@server/pm/limits';
import type { TaskListQuery } from '~/lib/tasks-filters';
import { TASK_TABLE_PAGE_SIZE } from '~/lib/tasks-view';

/** Every column the board can have, in board order (left to right). */
const ALL_COLUMNS: readonly TaskStatus[] = ['todo', 'in_progress', 'in_review', 'done', 'canceled'];

/** Statuses a due-date filter cannot match: the server only puts open tasks in a schedule group. */
const CLOSED: readonly TaskStatus[] = ['done', 'canceled'];

/** Cards per column page; the same 20 as a Tabel page. */
export const KANBAN_PAGE_SIZE = TASK_TABLE_PAGE_SIZE;

/**
 * The columns shown: "Menunggu diperiksa" only while the review flow is on (S4), otherwise no
 * task can be in it and an always-empty column would only take width.
 */
export function kanbanStatuses(reviewEnabled: boolean = TASK_REVIEW_UI_ENABLED): TaskStatus[] {
  return ALL_COLUMNS.filter((s) => reviewEnabled || s !== 'in_review');
}

/** Whether `?tenggat=` is left out of this column (finished and canceled tasks have no schedule group). */
export const dueIgnoredIn = (status: TaskStatus, query: Pick<TaskListQuery, 'due'>) =>
  query.due !== undefined && CLOSED.includes(status);

/**
 * The query of one column: the board's filters with `status` replaced by the column's, 20 per
 * page, and without the due filter in Selesai/Dibatalkan, which would always be empty with it.
 * `page` is left to `useTaskPage`.
 */
export function columnQuery(query: TaskListQuery, status: TaskStatus): TaskListQuery {
  const { page: _page, due, ...rest } = query;
  return {
    ...rest,
    ...(due && !dueIgnoredIn(status, query) ? { due } : {}),
    status: [status],
    limit: KANBAN_PAGE_SIZE,
  };
}

/** Texts of the board. */
export const KANBAN_COPY = {
  boardLabel: 'Papan Kanban tugas',
  columnEmpty: 'Belum ada tugas',
  columnLoadFailed: (status: string) => `Kolom ${status} gagal dimuat.`,
  columnCount: (n: number) => `${n} tugas`,
  columnPager: (status: string) => `Halaman kolom ${status}`,
  dueIgnored: 'Saringan tenggat tidak berlaku di kolom ini.',
  steps: (done: number, total: number) => `${done}/${total}`,
  stepsLabel: (done: number, total: number) => `${done} dari ${total} langkah selesai`,
  kindLabel: (name: string) => `Jenis: ${name}`,
} as const;
