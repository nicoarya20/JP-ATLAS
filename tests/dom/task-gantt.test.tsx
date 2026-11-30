/**
 * Tampilan Gantt tugas (V3, DOM): dated tasks become bars and diamonds with spoken labels, undated ones
 * go under "Tanpa tanggal", more than 100 matches show the cap note, the today line follows the
 * route loader's (server) date, and the project tab, empty, loading-failure states behave.
 */
import '../support/dom-env';
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TASK_GANTT_COPY } from '../../app/components/tasks/gantt/task-gantt.copy';
import { TASK_GANTT_LIMIT } from '../../app/components/tasks/TaskGanttView';
import { TaskListView } from '../../app/components/tasks/TaskListView';
import { EMPTY_COPY, LIST_COPY } from '../../app/components/tasks/tasks.copy';
import type { TaskListItem } from '../../app/lib/tasks-api';
import { parseTaskFilters } from '../../app/lib/tasks-filters';
import { useUrlFilters } from '../../app/lib/use-url-filters';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

const VIEWER = 'u-me'; // test-only
const SERVER_TODAY = '2026-10-07'; // test-only: a Wednesday, not the machine's date

const task = (n: number, over: Partial<TaskListItem> = {}): TaskListItem => ({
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
  ...over,
});

const BAR = task(1, {
  title: 'Pasang keramik',
  startDate: '2026-10-05',
  dueDate: '2026-10-09',
  status: 'in_progress',
});
const LATE = task(2, { title: 'Beli semen', dueDate: '2026-10-06', labels: ['overdue'] });
const START = task(3, { title: 'Cat dinding', startDate: '2026-10-12' });
const UNDATED = task(4, { title: 'Pilih warna lampu' });

/** What the mocked `GET /api/app/tasks` answers; tests swap it before rendering. */
let answer: { status: number; items: TaskListItem[]; total: number } = {
  status: 200,
  items: [],
  total: 0,
};
let requests: URL[] = [];
let restore: () => void = () => {};
beforeEach(() => {
  requests = [];
  answer = { status: 200, items: [BAR, LATE, START, UNDATED], total: 4 };
  const spy = spyOn(globalThis, 'fetch').mockImplementation((async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    requests.push(url);
    const body =
      answer.status === 200
        ? { items: answer.items, nextCursor: null, caps: {}, total: answer.total, page: 1 }
        : { error: 'Server sedang bermasalah.', code: 'INTERNAL', status: answer.status };
    return new Response(JSON.stringify(body), {
      status: answer.status,
      headers: { 'content-type': 'application/json' },
    });
  }) as unknown as typeof fetch);
  restore = () => spy.mockRestore();
});
afterEach(() => restore());

function Page({ lockedProjectId }: { lockedProjectId?: string }) {
  const { filters, resetFilters } = useUrlFilters(parseTaskFilters);
  return (
    <TaskListView
      filters={filters}
      viewerId={VIEWER}
      lockedProjectId={lockedProjectId}
      onResetFilters={() => resetFilters([])}
    />
  );
}

async function loaded() {
  await settle();
  await settle();
}

const GANTT_PATH = '/app/tasks?lingkup=semua&tampilan=gantt';
/** `today: null` = the route sends no date. Retries are off so a failed load shows at once. */
const render = (path = GANTT_PATH, today: string | null = SERVER_TODAY) =>
  renderDom(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Page />
    </QueryClientProvider>,
    { path, loaderData: today ? { today } : {} },
  );
const mark = (title: string) =>
  document.querySelector<HTMLElement>(`[data-gantt-mark][aria-label^="${title}:"]`);

describe('task timeline', () => {
  test('draws a bar, a diamond and a start stub, with title links and spoken labels', async () => {
    const { screen } = await render();
    await loaded();
    expect(screen.getByRole('region', { name: TASK_GANTT_COPY.regionLabel })).toBeDefined();

    const bar = mark('Pasang keramik');
    expect(bar?.dataset.ganttMark).toBe('bar');
    expect(bar?.getAttribute('aria-label')).toBe(
      'Pasang keramik: 5 Okt 2026 sampai 9 Okt 2026. Status Sedang dikerjakan.',
    );
    expect(bar?.getAttribute('href')).toBe('/app/tasks/1');

    const late = mark('Beli semen');
    expect(late?.dataset.ganttMark).toBe('due');
    expect(late?.getAttribute('aria-label')).toBe(
      'Beli semen: tenggat 6 Okt 2026. Status Belum dikerjakan. Terlambat.',
    );
    expect(screen.getAllByText(TASK_GANTT_COPY.overdue).length).toBeGreaterThan(0);

    expect(mark('Cat dinding')?.dataset.ganttMark).toBe('start');

    const title = screen.getByRole('link', { name: 'Pasang keramik' });
    expect(title.getAttribute('href')).toBe('/app/tasks/1');
    expect(screen.getAllByText(`${LIST_COPY.taskNumber(1)} · Renovasi Dapur`).length).toBe(1);
    expect(requests.at(-1)?.searchParams.get('limit')).toBe(String(TASK_GANTT_LIMIT));
    expect(requests.at(-1)?.searchParams.get('page')).toBe('1');
  });

  test('lists undated tasks under "Tanpa tanggal", not as bars', async () => {
    const { screen } = await render();
    await loaded();
    const section = screen.getByRole('region', { name: TASK_GANTT_COPY.unscheduledTitle });
    expect(section.textContent).toContain('Pilih warna lampu');
    expect(mark('Pilih warna lampu')).toBeNull();
  });

  test('draws the today line from the loader date, not the browser clock', async () => {
    const { screen } = await render(GANTT_PATH, '2026-10-08');
    await loaded();
    expect(screen.getByText(TASK_GANTT_COPY.todayIn('8 Okt 2026'))).toBeDefined();
    const lines = document.querySelectorAll<HTMLElement>('[data-gantt-today]');
    expect(lines.length).toBe(3); // one per drawn row
    // Range Mon 5 Oct – Sun 18 Oct (14 days); 8 Oct is day 3, its centre at 3.5 / 14.
    expect(lines[0]?.style.left).toBe(`${(3.5 / 14) * 100}%`);
  });

  test('draws no today line when the route sends no date', async () => {
    const { screen } = await render(GANTT_PATH, null);
    await loaded();
    expect(mark('Pasang keramik')).not.toBeNull();
    expect(document.querySelector('[data-gantt-today]')).toBeNull();
    expect(screen.queryByText(TASK_GANTT_COPY.today)).toBeNull();
  });

  test('says how many are shown when more than the limit match', async () => {
    answer.total = 250;
    const { screen } = await render();
    await loaded();
    expect(screen.getByText(TASK_GANTT_COPY.capped(4, 250))).toBeDefined();
  });

  test('has no cap note when everything fits', async () => {
    const { screen } = await render();
    await loaded();
    expect(screen.queryByText(TASK_GANTT_COPY.capped(4, 4))).toBeNull();
  });
});

describe('states', () => {
  test('shows only "Tanpa tanggal" with a hint when no task has a date', async () => {
    answer = { status: 200, items: [UNDATED], total: 1 };
    const { screen } = await render();
    await loaded();
    expect(screen.getByText(TASK_GANTT_COPY.nothingToDraw)).toBeDefined();
    expect(screen.queryByRole('region', { name: TASK_GANTT_COPY.regionLabel })).toBeNull();
    expect(screen.getByRole('region', { name: TASK_GANTT_COPY.unscheduledTitle })).toBeDefined();
  });

  test('shows the list empty state when nothing matches', async () => {
    answer = { status: 200, items: [], total: 0 };
    const { screen } = await render();
    await loaded();
    expect(screen.getByText(EMPTY_COPY.allTitle)).toBeDefined();
    expect(screen.queryByRole('region', { name: TASK_GANTT_COPY.regionLabel })).toBeNull();
    expect(screen.queryByText(TASK_GANTT_COPY.nothingToDraw)).toBeNull();
  });

  test('a failed load says so and "Coba lagi" fetches again', async () => {
    answer = { status: 500, items: [], total: 0 };
    const { screen } = await render();
    await loaded();
    expect(screen.getByText(LIST_COPY.loadFailed)).toBeDefined();
    answer = { status: 200, items: [BAR], total: 1 };
    const before = requests.length;
    fireEvent.click(screen.getByRole('button', { name: LIST_COPY.retry }));
    await loaded();
    expect(requests.length).toBeGreaterThan(before);
    expect(mark('Pasang keramik')).not.toBeNull();
  });

  test('the project tab asks only for that project', async () => {
    await renderDom(<Page lockedProjectId="p-9" />, {
      path: '/app/projects/p-9/tasks?tampilan=gantt',
      loaderData: { today: SERVER_TODAY },
    });
    await loaded();
    const sp = requests.at(-1)?.searchParams;
    expect([sp?.get('scope'), sp?.get('projectId')]).toEqual(['project', 'p-9']);
    expect(mark('Pasang keramik')).not.toBeNull();
  });
});
