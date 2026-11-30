/**
 * Views of the task list (Tampilan Tugas): Tabel (default), Kanban and Gantt in `?tampilan=`, and the
 * rules each view applies to the shared URL filters. Switching views keeps every filter; only the
 * page (`?hal=`) starts over. Pure apart from types, so loaders and components read the same rules.
 */
import type { ReactNode } from 'react';
import type { TaskFilters, TaskListQuery } from './tasks-filters';

export const TASK_VIEWS = ['tabel', 'kanban', 'gantt'] as const;
export type TaskView = (typeof TASK_VIEWS)[number];
export const TASK_VIEW_DEFAULT: TaskView = 'tabel';

/** Rows of one keyset page (schedule groups, Kanban/Gantt base); the server clamps it anyway. */
export const TASK_PAGE_SIZE = 30;

/** Rows per numbered page of the Tabel view; the pager only appears when more tasks match. */
export const TASK_TABLE_PAGE_SIZE = 20;

type Scope = { lockedProjectId?: string };

/**
 * Kanban columns are the statuses, so the status chips are hidden there and `?status=` does not
 * narrow the board (V2 sets `query.status` per column). Tabel and Gantt keep the chips.
 */
export const statusChipsApply = (f: Pick<TaskFilters, 'tampilan'>) => f.tampilan !== 'kanban';

/**
 * "Tugas saya" in the Tabel view is shown in schedule groups; only open tasks belong to one, a
 * project tab is a plain list, and picking one due date already is a single group, shown flat.
 * Kanban and Gantt never group.
 */
export function isGroupedView(f: TaskFilters, opts: Scope = {}): boolean {
  return (
    f.tampilan === 'tabel' &&
    !opts.lockedProjectId &&
    f.lingkup === 'saya' &&
    f.status === 'aktif' &&
    !f.tenggat
  );
}

/** The flat Tabel view: numbered pages of `TASK_TABLE_PAGE_SIZE` rows (`?hal=`). */
export const isNumberedTable = (f: TaskFilters, opts: Scope = {}) =>
  f.tampilan === 'tabel' && !isGroupedView(f, opts);

/**
 * Props of the Kanban and Gantt views (`TaskKanbanView`, `TaskGanttView`), final for phase 2:
 * `TaskListView` renders one of them instead of the table when `?tampilan=` asks for it.
 */
export type TaskViewProps = {
  /**
   * The list query of the URL filters (`toTaskQuery`): scope, project, person, priority, search,
   * due and sort, without `page`. Kanban replaces `status` per column and pages each column with
   * `useTaskPage({ ...query, status: [s] }, n)`; Gantt reads its rows with the same filters.
   */
  query: TaskListQuery;
  /** The parsed URL filters, e.g. for the sort or to tell whether anything narrows the list. */
  filters: TaskFilters;
  /** The signed-in user (`orang=saya`). */
  viewerId: string;
  /** Project tab: the list is pinned to this project (`query.scope === 'project'`). */
  lockedProjectId?: string;
  /** The empty state `TaskListView` built (first use, or "no match" with "Hapus saringan"). */
  empty: ReactNode;
};
