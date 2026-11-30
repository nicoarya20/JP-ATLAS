/**
 * Views of the task list (Tampilan Tugas V1): `?tampilan=` and `?hal=` in the URL, which view
 * groups, which pages by number, and what Kanban ignores because its columns are the statuses.
 */
import { describe, expect, it } from 'bun:test';
import {
  DEFAULT_TASK_FILTERS,
  hasTaskFilters,
  isGroupedView,
  parseTaskFilters,
  taskFiltersToParams,
  toTaskQuery,
} from '../app/lib/tasks-filters';
import {
  isNumberedTable,
  statusChipsApply,
  TASK_PAGE_SIZE,
  TASK_TABLE_PAGE_SIZE,
} from '../app/lib/tasks-view';
import { mergeFilterParams } from '../app/lib/use-url-filters';
import { TASK_PAGE_NUMBER_MAX } from '../server/task/task.paging';

const parse = (qs: string) => parseTaskFilters(new URLSearchParams(qs));
const ctx = { viewerId: 'user-me' }; // test-only

describe('?tampilan= and ?hal=', () => {
  it('defaults to the Tabel view on page 1 and leaves both out of a clean URL', () => {
    expect(parse('')).toMatchObject({ tampilan: 'tabel', hal: 1 });
    expect(taskFiltersToParams(DEFAULT_TASK_FILTERS).toString()).toBe('');
  });

  it.each(['kanban', 'gantt'] as const)('reads tampilan=%s and writes it back', (view) => {
    const f = parse(`tampilan=${view}&lingkup=semua`);
    expect(f.tampilan).toBe(view);
    expect(parseTaskFilters(taskFiltersToParams(f))).toEqual(f);
  });

  it.each([
    ['tampilan=papan', { tampilan: 'tabel' }],
    ['hal=0', { hal: 1 }],
    ['hal=-3', { hal: 1 }],
    ['hal=dua', { hal: 1 }],
    [`hal=${TASK_PAGE_NUMBER_MAX + 5}`, { hal: TASK_PAGE_NUMBER_MAX }],
  ])('falls back or clamps for %s', (qs, expected) => {
    expect(parse(qs)).toMatchObject(expected);
  });

  it('keeps every other filter when only the view changes, and starts the page over', () => {
    const sp = new URLSearchParams('lingkup=semua&status=belum&q=cat&prioritas=tinggi&hal=3');
    const next = parse(mergeFilterParams(sp, { tampilan: 'kanban' }).toString());
    expect(next).toEqual({ ...parse(sp.toString()), tampilan: 'kanban', hal: 1 });
  });

  it('goes back to page 1 when a filter or the sort changes', () => {
    const sp = new URLSearchParams('lingkup=semua&hal=4');
    expect(parse(mergeFilterParams(sp, { status: 'selesai' }).toString()).hal).toBe(1);
    expect(parse(mergeFilterParams(sp, { urut: 'terbaru' }).toString()).hal).toBe(1);
    expect(parse(mergeFilterParams(sp, { hal: 2 }).toString()).hal).toBe(2);
  });
});

describe('which view pages how', () => {
  it('numbers the pages of the flat table with 20 rows each', () => {
    const q = toTaskQuery(parse('lingkup=semua&hal=3'), ctx);
    expect(q).toMatchObject({ page: 3, limit: TASK_TABLE_PAGE_SIZE });
    expect(TASK_TABLE_PAGE_SIZE).toBe(20);
    expect(toTaskQuery(parse('hal=2'), { ...ctx, lockedProjectId: 'p-1' }).page).toBe(2);
  });

  it('keeps "Tugas saya · Aktif" in schedule groups, paged by cursor', () => {
    const f = parse('hal=2');
    expect(isGroupedView(f)).toBe(true);
    expect(isNumberedTable(f)).toBe(false);
    expect(toTaskQuery(f, ctx)).toMatchObject({ limit: TASK_PAGE_SIZE });
    expect('page' in toTaskQuery(f, ctx)).toBe(false);
  });

  it.each(['kanban', 'gantt'])('never groups or numbers the %s view', (view) => {
    const f = parse(`tampilan=${view}&hal=2`);
    expect(isGroupedView(f)).toBe(false);
    expect(isNumberedTable(f)).toBe(false);
    expect('page' in toTaskQuery(f, ctx)).toBe(false);
  });
});

describe('Kanban and the status chips', () => {
  it('hides the status chips in Kanban only', () => {
    expect(statusChipsApply(parse('tampilan=kanban'))).toBe(false);
    expect(statusChipsApply(parse('tampilan=gantt'))).toBe(true);
    expect(statusChipsApply(parse(''))).toBe(true);
  });

  it('does not count a hidden status chip as a filter in Kanban', () => {
    expect(hasTaskFilters(parse('status=selesai'))).toBe(true);
    expect(hasTaskFilters(parse('status=selesai&tampilan=kanban'))).toBe(false);
    expect(hasTaskFilters(parse('q=cat&tampilan=kanban'))).toBe(true);
  });
});
