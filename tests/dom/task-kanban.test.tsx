/**
 * Tampilan Tugas V2 (DOM): the Kanban board shows one column per status with its total, pages a
 * column of more than 20 cards on its own, moves a task with the card's next-step button and
 * reloads the columns, and keeps the board up when one column fails ("Coba lagi").
 */
import '../support/dom-env';
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import type { TaskStatus } from '@server/pm/enums';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { KANBAN_COPY } from '../../app/components/tasks/kanban/kanban';
import { TaskKanbanView } from '../../app/components/tasks/TaskKanbanView';
import { PAGINATION_COPY } from '../../app/components/ui/ListPagination';
import type { TaskListItem } from '../../app/lib/tasks-api';
import { parseTaskFilters, toTaskQuery } from '../../app/lib/tasks-filters';
import { useUrlFilters } from '../../app/lib/use-url-filters';
import { fireEvent, renderDom, settle, setupDomFile, within } from '../support/dom-render';

setupDomFile();
// Loaded after `dom-env`, like `dom-render` does (a static import would load React DOM too early).
const { act } = await import('@testing-library/react');

const VIEWER = 'u-me'; // test-only

/** Tasks per status the mocked API holds; `in_progress` grows when a task starts. test-only */
let totals: Record<TaskStatus, number>;
/** Statuses whose list request answers 500. test-only */
let failing: Set<TaskStatus>;
let requests: { method: string; url: URL }[] = [];
let restore: () => void = () => {};

const task = (status: TaskStatus, n: number): TaskListItem => ({
  id: `t-${status}-${n}`,
  number: n,
  title: `${status} nomor ${n}`,
  status,
  priority: 'medium',
  dueDate: null,
  startDate: null,
  assignee: n === 1 ? { id: VIEWER, name: 'Sari Dewi' } : null,
  project: { id: 'p-1', name: 'Renovasi Dapur', status: 'active' },
  phase: null,
  kind: { id: 'k-1', name: 'Pekerjaan', baseKind: 'task' },
  labels: [],
  checklist: n === 1 ? { done: 3, total: 5 } : { done: 0, total: 0 },
  primary: status === 'todo' && n === 1 ? 'start' : null,
  can: {},
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

beforeEach(() => {
  totals = { todo: 45, in_progress: 3, in_review: 0, done: 0, canceled: 2 };
  failing = new Set();
  requests = [];
  const spy = spyOn(globalThis, 'fetch').mockImplementation((async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    const req = input instanceof Request ? input : null;
    const url = new URL(req ? req.url : String(input));
    const method = (req?.method ?? init?.method ?? 'GET').toUpperCase();
    requests.push({ method, url });
    if (method === 'POST' && url.pathname.endsWith('/start')) {
      totals.todo -= 1;
      totals.in_progress += 1;
      return json({ task: task('in_progress', 1), can: {} });
    }
    const status = url.searchParams.getAll('status').flatMap((s) => s.split(','))[0] as TaskStatus;
    if (failing.has(status)) return json({ error: 'Gagal', code: 'INTERNAL', status: 500 }, 500);
    const page = Number(url.searchParams.get('page') ?? 1);
    const limit = Number(url.searchParams.get('limit'));
    const from = (page - 1) * limit + 1;
    const count = Math.max(0, Math.min(limit, totals[status] - from + 1));
    const items = Array.from({ length: count }, (_, i) => task(status, from + i));
    return json({ items, nextCursor: null, caps: {}, total: totals[status], page });
  }) as unknown as typeof fetch);
  restore = () => spy.mockRestore();
});
afterEach(() => restore());

/** The board on the URL filters, as `TaskListView` builds its props. */
function Board({ lockedProjectId }: { lockedProjectId?: string }) {
  const { filters } = useUrlFilters(parseTaskFilters);
  const query = toTaskQuery(filters, { viewerId: VIEWER, lockedProjectId });
  return (
    <TaskKanbanView
      query={query}
      filters={filters}
      viewerId={VIEWER}
      lockedProjectId={lockedProjectId}
      empty={<p>Papan kosong</p>}
    />
  );
}

/** Board on `search`, under a client that does not retry, so a failing column shows at once. */
async function renderBoard(search = 'tampilan=kanban&lingkup=semua', lockedProjectId?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const out = await renderDom(
    <QueryClientProvider client={client}>
      <Board lockedProjectId={lockedProjectId} />
    </QueryClientProvider>,
    { path: `/app/tasks?${search}` },
  );
  await loaded();
  return out;
}

async function loaded() {
  await settle();
  await settle();
}

const column = (screen: ReturnType<typeof within>, name: string) =>
  screen.getByRole('region', { name });

const listRequests = (status: TaskStatus) =>
  requests.filter(
    (r) => r.method === 'GET' && r.url.searchParams.getAll('status').join(',') === status,
  );

describe('columns', () => {
  test('one column per status with its total; no review column; empty column says so', async () => {
    const { screen } = await renderBoard();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['Belum dikerjakan', 'Sedang dikerjakan', 'Selesai', 'Dibatalkan']);
    expect(within(column(screen, 'Belum dikerjakan')).getByLabelText('45 tugas')).toBeDefined();
    expect(within(column(screen, 'Sedang dikerjakan')).getByLabelText('3 tugas')).toBeDefined();
    expect(within(column(screen, 'Selesai')).getByText(KANBAN_COPY.columnEmpty)).toBeDefined();
    expect(listRequests('todo')[0]?.url.searchParams.get('limit')).toBe('20');
  });

  test('a card shows kind, priority, number, project, steps and the assignee', async () => {
    const { screen } = await renderBoard();
    const todo = within(column(screen, 'Belum dikerjakan'));
    expect(todo.getAllByText('Pekerjaan').length).toBe(20);
    expect(todo.getByText('#1 · Renovasi Dapur')).toBeDefined();
    expect(todo.getByLabelText(KANBAN_COPY.stepsLabel(3, 5))).toBeDefined();
    expect(todo.getByText('Sari Dewi')).toBeDefined();
    expect(todo.getAllByText('Belum ada yang mengerjakan').length).toBe(19);
  });

  test('the project tab leaves the project name out', async () => {
    const { screen } = await renderBoard('tampilan=kanban', 'p-1');
    const todo = within(column(screen, 'Belum dikerjakan'));
    expect(todo.getByText('#1')).toBeDefined();
    expect(screen.queryByText('#1 · Renovasi Dapur')).toBeNull();
  });

  test('every column empty shows the board empty state', async () => {
    totals = { todo: 0, in_progress: 0, in_review: 0, done: 0, canceled: 0 };
    const { screen } = await renderBoard();
    expect(screen.getByText('Papan kosong')).toBeDefined();
  });

  test('a due filter is left out of Selesai and Dibatalkan, with a note', async () => {
    const { screen } = await renderBoard('tampilan=kanban&lingkup=semua&tenggat=terlambat');
    expect(listRequests('todo')[0]?.url.searchParams.get('due')).not.toBeNull();
    expect(listRequests('done')[0]?.url.searchParams.get('due')).toBeNull();
    expect(within(column(screen, 'Selesai')).getByText(KANBAN_COPY.dueIgnored)).toBeDefined();
    expect(
      within(column(screen, 'Belum dikerjakan')).queryByText(KANBAN_COPY.dueIgnored),
    ).toBeNull();
  });
});

describe('column pages', () => {
  test('only a column over 20 cards has a pager, and paging moves that column alone', async () => {
    const { screen } = await renderBoard();
    const pagers = screen.getAllByRole('navigation').map((n) => n.getAttribute('aria-label'));
    expect(pagers).toEqual([KANBAN_COPY.columnPager('Belum dikerjakan')]);
    const todo = within(column(screen, 'Belum dikerjakan'));
    expect(todo.getByText(PAGINATION_COPY.range(1, 20, 45, 'tugas'))).toBeDefined();

    fireEvent.click(todo.getByRole('button', { name: PAGINATION_COPY.page(2) }));
    await loaded();
    expect(todo.getByText(PAGINATION_COPY.range(21, 40, 45, 'tugas'))).toBeDefined();
    expect(todo.getByText('todo nomor 21')).toBeDefined();
    expect(listRequests('todo').at(-1)?.url.searchParams.get('page')).toBe('2');
    for (const s of ['in_progress', 'done', 'canceled'] as const) {
      expect(listRequests(s).every((r) => r.url.searchParams.get('page') === '1')).toBe(true);
    }
  });
  test('a filter change takes every column back to page 1', async () => {
    const { screen, router } = await renderBoard();
    const todo = () => within(column(screen, 'Belum dikerjakan'));
    fireEvent.click(todo().getByRole('button', { name: PAGINATION_COPY.page(2) }));
    await loaded();
    expect(todo().getByText(PAGINATION_COPY.range(21, 40, 45, 'tugas'))).toBeDefined();

    await act(() => router.navigate('/app/tasks?tampilan=kanban&lingkup=semua&q=nomor'));
    await loaded();
    expect(todo().getByText(PAGINATION_COPY.range(1, 20, 45, 'tugas'))).toBeDefined();
    const last = listRequests('todo').at(-1)?.url.searchParams;
    expect([last?.get('page'), last?.get('q')]).toEqual(['1', 'nomor']);
  });
});

describe('next step', () => {
  test('"Mulai kerjakan" on a card starts the task and reloads both columns', async () => {
    const { screen } = await renderBoard();
    const before = { todo: listRequests('todo').length, doing: listRequests('in_progress').length };
    const todo = within(column(screen, 'Belum dikerjakan'));
    fireEvent.click(todo.getByRole('button', { name: 'Mulai kerjakan' }));
    await loaded();
    await loaded();
    expect(requests.some((r) => r.method === 'POST' && r.url.pathname.endsWith('/1/start'))).toBe(
      true,
    );
    expect(listRequests('todo').length).toBeGreaterThan(before.todo);
    expect(listRequests('in_progress').length).toBeGreaterThan(before.doing);
    expect(todo.getByLabelText('44 tugas')).toBeDefined();
    expect(within(column(screen, 'Sedang dikerjakan')).getByLabelText('4 tugas')).toBeDefined();
  });
});

describe('a failing column', () => {
  test('shows its own error with "Coba lagi" while the other columns stay', async () => {
    failing.add('canceled');
    const { screen } = await renderBoard();
    const canceled = within(column(screen, 'Dibatalkan'));
    expect(canceled.getByText(KANBAN_COPY.columnLoadFailed('Dibatalkan'))).toBeDefined();
    expect(within(column(screen, 'Belum dikerjakan')).getByLabelText('45 tugas')).toBeDefined();

    failing.clear();
    fireEvent.click(canceled.getByRole('button', { name: 'Coba lagi' }));
    await loaded();
    expect(canceled.queryByText(KANBAN_COPY.columnLoadFailed('Dibatalkan'))).toBeNull();
    expect(canceled.getByLabelText('2 tugas')).toBeDefined();
  });
});
