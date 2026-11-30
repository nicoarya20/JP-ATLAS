/** Kanban board rules (Tampilan Tugas V2): which columns show and the list query of each column. */
import { describe, expect, test } from 'bun:test';
import {
  columnQuery,
  dueIgnoredIn,
  KANBAN_PAGE_SIZE,
  kanbanStatuses,
} from '../app/components/tasks/kanban/kanban';
import type { TaskListQuery } from '../app/lib/tasks-filters';
import { TASK_TABLE_PAGE_SIZE } from '../app/lib/tasks-view';

const BASE: TaskListQuery = {
  scope: 'all',
  status: ['todo', 'in_progress'],
  priority: ['high'],
  q: 'cat',
  due: 'overdue',
  sort: 'due',
  limit: 30,
  page: 3,
}; // test-only

describe('kanbanStatuses', () => {
  test('four columns while review is off, in board order', () => {
    expect(kanbanStatuses(false)).toEqual(['todo', 'in_progress', 'done', 'canceled']);
  });
  test('"Menunggu diperiksa" joins after "Sedang dikerjakan" once review is on', () => {
    expect(kanbanStatuses(true)).toEqual(['todo', 'in_progress', 'in_review', 'done', 'canceled']);
  });
  test('the default follows the review flag, which is off today', () => {
    expect(kanbanStatuses()).not.toContain('in_review');
  });
});

describe('columnQuery', () => {
  test('replaces the status, pages by 20 and drops the URL page', () => {
    const q = columnQuery(BASE, 'in_progress');
    expect(q.status).toEqual(['in_progress']);
    expect(q.limit).toBe(KANBAN_PAGE_SIZE);
    expect(KANBAN_PAGE_SIZE).toBe(TASK_TABLE_PAGE_SIZE);
    expect(q.page).toBeUndefined();
    expect([q.scope, q.priority, q.q, q.sort]).toEqual(['all', ['high'], 'cat', 'due']);
  });
  test('keeps the due filter in open columns only', () => {
    expect(columnQuery(BASE, 'todo').due).toBe('overdue');
    expect(columnQuery(BASE, 'in_progress').due).toBe('overdue');
    expect('due' in columnQuery(BASE, 'done')).toBe(false);
    expect('due' in columnQuery(BASE, 'canceled')).toBe(false);
  });
  test('dueIgnoredIn is true only for a closed column with a due filter set', () => {
    expect(dueIgnoredIn('done', BASE)).toBe(true);
    expect(dueIgnoredIn('canceled', BASE)).toBe(true);
    expect(dueIgnoredIn('todo', BASE)).toBe(false);
    expect(dueIgnoredIn('done', { due: undefined })).toBe(false);
  });
});
