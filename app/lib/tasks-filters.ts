/**
 * Task list filters in the URL (Indonesian keys and values) and their API query (S2-08, M16).
 * `lingkup=semua` is parsed for everyone; the server decides what a Member may see. `orang=saya`
 * stays a word in the URL so a shared link means "the reader", and becomes an id only in the query.
 */
import type { ScheduleGroup } from '@server/metrics/schedule';
import type { ProjectPriority, TaskStatus } from '@server/pm/enums';
import { TASK_SEARCH_MAX, type TaskListScope, type TaskSort } from '@server/task/task.limits';
import { TASK_PAGE_NUMBER_MAX } from '@server/task/task.paging';
import {
  DUE_SLUGS,
  dueApplies,
  PRIORITY_SLUGS,
  type PrioritySlug,
  SCOPE_SLUGS,
  SORT_SLUGS,
  STATUS_SLUGS,
  type TaskDueSlug,
  type TaskScopeSlug,
  type TaskSortSlug,
  type TaskStatusSlug,
} from './tasks-filter-slugs';
import {
  isNumberedTable,
  statusChipsApply,
  TASK_PAGE_SIZE,
  TASK_TABLE_PAGE_SIZE,
  TASK_VIEW_DEFAULT,
  TASK_VIEWS,
  type TaskView,
} from './tasks-view';
import { PAGE_PARAM, readEnum, readInt, readList, readString } from './use-url-filters';

export { isGroupedView } from './tasks-view';
export type { PrioritySlug, TaskDueSlug, TaskScopeSlug, TaskSortSlug, TaskStatusSlug };
export { PRIORITY_SLUGS };

export const TASK_FILTER_PARAMS = {
  scope: 'lingkup',
  project: 'proyek',
  person: 'orang',
  priority: 'prioritas',
  status: 'status',
  due: 'tenggat',
  sort: 'urut',
  q: 'q',
  view: 'tampilan',
  page: PAGE_PARAM,
} as const;

/** `orang=saya`: the signed-in reader, resolved to an id by `toTaskQuery`. */
export const PERSON_ME = 'saya';

export type TaskFilters = {
  lingkup: TaskScopeSlug;
  /** Project id, or null for every project. */
  proyek: string | null;
  /** User id, `PERSON_ME`, or null for anyone. */
  orang: string | null;
  /** Empty = every priority. */
  prioritas: PrioritySlug[];
  status: TaskStatusSlug;
  /** One schedule group of the open tasks, or null for any due date; always null for finished statuses. */
  tenggat: TaskDueSlug | null;
  urut: TaskSortSlug;
  q: string;
  tampilan: TaskView;
  /** 1-based page of the flat Tabel view; any other filter change drops it (`mergeFilterParams`). */
  hal: number;
};

export const DEFAULT_TASK_FILTERS: TaskFilters = {
  lingkup: 'saya',
  proyek: null,
  orang: null,
  prioritas: [],
  status: 'aktif',
  tenggat: null,
  urut: 'tenggat',
  q: '',
  tampilan: TASK_VIEW_DEFAULT,
  hal: 1,
};

const keysOf = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[];
const isSlug = <T extends object>(o: T, v: string): v is keyof T & string => Object.hasOwn(o, v);

/** URL → filters; unknown values (typos, old links) fall back to the defaults. */
export function parseTaskFilters(sp: URLSearchParams): TaskFilters {
  const P = TASK_FILTER_PARAMS;
  const D = DEFAULT_TASK_FILTERS;
  const status = readEnum(sp, P.status, keysOf(STATUS_SLUGS), D.status);
  const due = readString(sp, P.due);
  return {
    lingkup: readEnum(sp, P.scope, keysOf(SCOPE_SLUGS), D.lingkup),
    proyek: readString(sp, P.project) || null,
    orang: readString(sp, P.person) || null,
    prioritas: readList(sp, P.priority).filter((v) => isSlug(PRIORITY_SLUGS, v)),
    status,
    tenggat: dueApplies(status) && isSlug(DUE_SLUGS, due) ? due : null,
    urut: readEnum(sp, P.sort, keysOf(SORT_SLUGS), D.urut),
    q: readString(sp, P.q).slice(0, TASK_SEARCH_MAX),
    tampilan: readEnum(sp, P.view, TASK_VIEWS, D.tampilan),
    hal: readInt(sp, P.page, { fallback: D.hal, min: 1, max: TASK_PAGE_NUMBER_MAX }),
  };
}

/** Filters → URL, leaving defaults out so a clean list has a clean address. */
export function taskFiltersToParams(f: TaskFilters): URLSearchParams {
  const P = TASK_FILTER_PARAMS;
  const D = DEFAULT_TASK_FILTERS;
  const sp = new URLSearchParams();
  if (f.lingkup !== D.lingkup) sp.set(P.scope, f.lingkup);
  if (f.proyek) sp.set(P.project, f.proyek);
  if (f.orang) sp.set(P.person, f.orang);
  if (f.prioritas.length > 0) sp.set(P.priority, f.prioritas.join(','));
  if (f.status !== D.status) sp.set(P.status, f.status);
  if (f.tenggat) sp.set(P.due, f.tenggat);
  if (f.urut !== D.urut) sp.set(P.sort, f.urut);
  if (f.q.trim()) sp.set(P.q, f.q.trim());
  if (f.tampilan !== D.tampilan) sp.set(P.view, f.tampilan);
  if (f.hal !== D.hal) sp.set(P.page, String(f.hal));
  return sp;
}

/** Query for `GET /api/app/tasks` (`server/api/app-tasks.schema.ts`); `page` only in the flat Tabel view, else a per-page cursor. */
export type TaskListQuery = {
  scope: TaskListScope;
  projectId?: string;
  assigneeId?: string;
  status: TaskStatus[];
  priority?: ProjectPriority[];
  q?: string;
  due?: ScheduleGroup;
  sort: TaskSort;
  limit: number;
  page?: number;
};

export type TaskQueryContext = {
  /** The signed-in user, for `orang=saya`. */
  viewerId: string;
  /** Project tab (S2-14): the list is pinned to this project and the scope/project filters are ignored. */
  lockedProjectId?: string;
  limit?: number;
};

/**
 * "Tugas saya" already means "assigned to me", so the Orang filter only applies to "Semua tugas"
 * and to a project tab; elsewhere a stale `orang` in the URL is ignored instead of emptying the list.
 */
export const personApplies = (f: Pick<TaskFilters, 'lingkup'>, locked: boolean) =>
  locked || f.lingkup === 'semua';

export function toTaskQuery(f: TaskFilters, ctx: TaskQueryContext): TaskListQuery {
  const projectId = ctx.lockedProjectId ?? f.proyek ?? undefined;
  const person = personApplies(f, Boolean(ctx.lockedProjectId)) ? f.orang : null;
  const assigneeId = person === PERSON_ME ? ctx.viewerId : (person ?? undefined);
  const q = f.q.trim();
  const numbered = isNumberedTable(f, ctx);
  return {
    scope: ctx.lockedProjectId ? 'project' : SCOPE_SLUGS[f.lingkup],
    ...(projectId ? { projectId } : {}),
    ...(assigneeId ? { assigneeId } : {}),
    status: [...STATUS_SLUGS[f.status]],
    ...(f.prioritas.length > 0 ? { priority: f.prioritas.map((p) => PRIORITY_SLUGS[p]) } : {}),
    ...(q ? { q } : {}),
    ...(f.tenggat ? { due: DUE_SLUGS[f.tenggat] } : {}),
    sort: SORT_SLUGS[f.urut],
    limit: ctx.limit ?? (numbered ? TASK_TABLE_PAGE_SIZE : TASK_PAGE_SIZE),
    ...(numbered ? { page: f.hal } : {}),
  };
}

/** URL keys that narrow the list; "Hapus saringan" clears exactly these (scope and sort stay). */
export const TASK_NARROWING_PARAMS = [
  TASK_FILTER_PARAMS.status,
  TASK_FILTER_PARAMS.due,
  TASK_FILTER_PARAMS.project,
  TASK_FILTER_PARAMS.person,
  TASK_FILTER_PARAMS.priority,
  TASK_FILTER_PARAMS.q,
] as const;

/**
 * True when a status chip other than "Aktif" (not in Kanban), a due date, project, person, priority
 * or search narrows the list, so an empty result offers "Hapus saringan" instead of the first-use text.
 */
export function hasTaskFilters(f: TaskFilters, opts: { lockedProjectId?: string } = {}): boolean {
  return (
    (statusChipsApply(f) && f.status !== DEFAULT_TASK_FILTERS.status) ||
    f.tenggat !== null ||
    (!opts.lockedProjectId && f.proyek !== null) ||
    (f.orang !== null && personApplies(f, Boolean(opts.lockedProjectId))) ||
    f.prioritas.length > 0 ||
    f.q.trim() !== ''
  );
}
