/**
 * Tampilan Tugas V1 (DOM): the Tabel / Kanban / Gantt switch keeps every other filter, Kanban hides
 * the status chips, the flat table shows numbered pages once more than 20 tasks match, and a filter
 * change takes the table back to page 1.
 */
import '../support/dom-env';
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { KANBAN_COPY } from '../../app/components/tasks/kanban/kanban';
import { TaskFilters } from '../../app/components/tasks/TaskFilters';
import { TaskListView } from '../../app/components/tasks/TaskListView';
import { TASK_VIEW_COPY } from '../../app/components/tasks/TaskViewSwitch';
import { FILTER_COPY } from '../../app/components/tasks/tasks.copy';
import { PAGINATION_COPY } from '../../app/components/ui/ListPagination';
import type { TaskListItem } from '../../app/lib/tasks-api';
import { parseTaskFilters } from '../../app/lib/tasks-filters';
import { useUrlFilters } from '../../app/lib/use-url-filters';
import { fireEvent, renderDom, settle, setupDomFile, within } from '../support/dom-render';

setupDomFile();

const VIEWER = 'u-me'; // test-only
const TOTAL = 45; // test-only: three pages of 20

const task = (n: number): TaskListItem => ({
  id: `t-${n}`,
  number: n,
  title: `Tugas nomor ${n}`,
  status: 'todo',
  priority: 'medium',
  dueDate: null,
  startDate: null,
  assignee: null,
  project: { id: 'p-1', name: 'Renovasi Dapur', status: 'active' },
  phase: null,
  kind: { id: 'k-1', name: 'Pekerjaan', baseKind: 'task' },
  labels: [],
  checklist: { done: 0, total: 0 },
  primary: null,
  can: {},
});

/** Answers `GET /api/app/tasks?page=` with `TOTAL` tasks, 20 per page, and records each request. */
let requests: URL[] = [];
let restore: () => void = () => {};
beforeEach(() => {
  requests = [];
  const spy = spyOn(globalThis, 'fetch').mockImplementation((async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    requests.push(url);
    const page = Number(url.searchParams.get('page') ?? 1);
    const limit = Number(url.searchParams.get('limit'));
    const from = (page - 1) * limit + 1;
    const items = Array.from({ length: Math.max(0, Math.min(limit, TOTAL - from + 1)) }, (_, i) =>
      task(from + i),
    );
    const body = { items, nextCursor: null, caps: {}, total: TOTAL, page };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as unknown as typeof fetch);
  restore = () => spy.mockRestore();
});
afterEach(() => restore());

function Page() {
  const { filters, setFilters, resetFilters } = useUrlFilters(parseTaskFilters);
  return (
    <>
      <TaskFilters filters={filters} onChange={setFilters} projects={[]} people={[]} />
      <TaskListView filters={filters} viewerId={VIEWER} onResetFilters={() => resetFilters([])} />
    </>
  );
}

const params = (router: { state: { location: { search: string } } }) =>
  new URLSearchParams(router.state.location.search);

/** Lets the mocked fetch resolve and react-query render the page. */
async function loaded() {
  await settle();
  await settle();
}

describe('view switch', () => {
  test('Kanban keeps every other filter, hides the status chips, and Tabel brings them back', async () => {
    const { screen, router } = await renderDom(<Page />, {
      path: '/app/tasks?lingkup=semua&status=belum&q=cat&hal=2',
    });
    await loaded();
    const views = screen.getByRole('radiogroup', { name: TASK_VIEW_COPY.label });
    const radio = (name: string) => within(views).getByRole('radio', { name });
    expect((radio(TASK_VIEW_COPY.tabel) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole('group', { name: FILTER_COPY.statusLabel })).not.toBeNull();

    fireEvent.click(radio(TASK_VIEW_COPY.kanban));
    await loaded();
    const sp = params(router);
    expect(sp.get('tampilan')).toBe('kanban');
    expect([sp.get('lingkup'), sp.get('status'), sp.get('q')]).toEqual(['semua', 'belum', 'cat']);
    expect(sp.get('hal')).toBeNull();
    expect(screen.queryByRole('group', { name: FILTER_COPY.statusLabel })).toBeNull();
    expect(screen.getByRole('region', { name: KANBAN_COPY.boardLabel })).toBeDefined();

    fireEvent.click(radio(TASK_VIEW_COPY.tabel));
    await loaded();
    expect(params(router).get('tampilan')).toBeNull();
    expect(params(router).get('status')).toBe('belum');
    expect(screen.queryByRole('group', { name: FILTER_COPY.statusLabel })).not.toBeNull();
  });
});

describe('numbered table pages', () => {
  test('shows "1–20 dari 45 tugas" and moves to page 2 on click', async () => {
    const { screen, router } = await renderDom(<Page />, { path: '/app/tasks?lingkup=semua' });
    await loaded();
    expect(screen.getByText(PAGINATION_COPY.range(1, 20, TOTAL, 'tugas'))).toBeDefined();
    expect(requests.at(-1)?.searchParams.get('page')).toBe('1');
    expect(requests.at(-1)?.searchParams.get('limit')).toBe('20');

    fireEvent.click(screen.getByRole('button', { name: PAGINATION_COPY.page(2) }));
    await loaded();
    expect(params(router).get('hal')).toBe('2');
    expect(requests.at(-1)?.searchParams.get('page')).toBe('2');
    expect(screen.getByText(PAGINATION_COPY.range(21, 40, TOTAL, 'tugas'))).toBeDefined();
    expect(screen.getAllByText('Tugas nomor 21').length).toBeGreaterThan(0);
  });

  test('a status chip takes the table back to page 1', async () => {
    const { screen, router } = await renderDom(<Page />, {
      path: '/app/tasks?lingkup=semua&hal=3',
    });
    await loaded();
    expect(screen.getByText(PAGINATION_COPY.range(41, 45, TOTAL, 'tugas'))).toBeDefined();

    const chips = screen.getByRole('group', { name: FILTER_COPY.statusLabel });
    fireEvent.click(within(chips).getByText(FILTER_COPY.statusDone));
    await loaded();
    expect(params(router).get('hal')).toBeNull();
    expect(params(router).get('status')).toBe('selesai');
    expect(requests.at(-1)?.searchParams.get('page')).toBe('1');
    expect(screen.getByText(PAGINATION_COPY.range(1, 20, TOTAL, 'tugas'))).toBeDefined();
  });
});
