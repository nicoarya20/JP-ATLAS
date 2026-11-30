/**
 * Tugas page (S2-10, P3 §2 Tugas ①②④): "Tugas saya" in schedule groups in order with the server's
 * counts, the five-column "Semua tugas" table, the empty state ④ and the Q5 reason when the viewer
 * cannot create a task yet. The Tabel / Kanban / Gantt switch and numbered table pages come from
 * Tampilan Tugas V1; still no CSV or Tag filter.
 */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { SCHEDULE_GROUPS } from '@server/metrics/schedule';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import {
  type CreateTaskState,
  createTaskState,
  NEW_TASK_PATH,
} from '../../app/components/tasks/CreateTaskButton';
import type { TaskListSeed } from '../../app/components/tasks/TaskListView';
import { TASK_VIEW_COPY } from '../../app/components/tasks/TaskViewSwitch';
import {
  EMPTY_COPY,
  FILTER_COPY,
  LIST_COPY,
  PAGE_COPY,
  SCHEDULE_GROUP_LABELS,
} from '../../app/components/tasks/tasks.copy';
import { PAGINATION_COPY } from '../../app/components/ui/ListPagination';
import { type TaskCounts, type TaskListItem, taskKeys } from '../../app/lib/tasks-api';
import { parseTaskFilters, toTaskQuery } from '../../app/lib/tasks-filters';
import { TASK_TABLE_PAGE_SIZE } from '../../app/lib/tasks-view';
import TasksPage from '../../app/routes/app/tasks';

const CLOCK = { now: Date.parse('2026-10-07T03:00:00.000Z'), timeZone: 'UTC' }; // test-only
const VIEWER = 'u-me'; // test-only

type LoaderData = {
  seed: TaskListSeed;
  viewerId: string;
  create: CreateTaskState;
  projects: { value: string; label: string }[];
  people: { value: string; label: string }[];
};

/** Renders the page under a data router whose root loader supplies the clock (DateText needs it). */
async function render(
  search: string,
  loaderData: LoaderData,
  client = new QueryClient(),
): Promise<string> {
  const Page = TasksPage as unknown as (props: { loaderData: LoaderData }) => React.ReactNode;
  const handler = createStaticHandler([
    {
      id: 'root',
      path: '/',
      loader: () => ({ clock: CLOCK }),
      Component: () => <Page loaderData={loaderData} />,
    },
  ]);
  const context = await handler.query(new Request(`http://x/${search}`));
  if (context instanceof Response) throw new Error(`Unexpected redirect ${context.status}`);
  const router = createStaticRouter(handler.dataRoutes, context);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MantineProvider>
        <StaticRouterProvider router={router} context={context} hydrate={false} />
      </MantineProvider>
    </QueryClientProvider>,
  );
}

const counts = (mine: Partial<TaskCounts['mine']> = {}): TaskCounts => ({
  mine: { overdue: 0, today: 0, tomorrow: 0, week: 0, later: 0, none: 0, ...mine },
  byStatus: { todo: 0, in_progress: 0, in_review: 0, done: 0, canceled: 0 },
});

const task = (over: Partial<TaskListItem> = {}): TaskListItem => ({
  id: 't-1',
  number: 42,
  title: 'Pasang keramik dapur',
  status: 'todo',
  priority: 'high',
  dueDate: '2026-10-09',
  startDate: null,
  assignee: { id: 'u-2', name: 'Dodi' },
  project: { id: 'p-1', name: 'Renovasi Dapur', status: 'active' },
  phase: null,
  kind: { id: 'k-1', name: 'Pekerjaan', baseKind: 'task' },
  labels: [],
  checklist: { done: 0, total: 0 },
  primary: 'start',
  can: {},
  ...over,
});

/** Loader data for `search`, seeded the way the real loader does it. */
function data(
  search: string,
  over: { counts?: TaskCounts; items?: TaskListItem[]; create?: CreateTaskState } = {},
): LoaderData {
  const filters = parseTaskFilters(new URLSearchParams(search));
  return {
    seed: {
      query: toTaskQuery(filters, { viewerId: VIEWER }),
      counts: over.counts ?? null,
      // The flat table is numbered (Tampilan Tugas V1): the loader's first page carries `total`.
      first: over.items
        ? { items: over.items, nextCursor: null, caps: {}, total: over.items.length, page: 1 }
        : null,
      loadedAt: Date.now(),
    },
    viewerId: VIEWER,
    create: over.create ?? 'allowed',
    projects: [{ value: 'p-1', label: 'Renovasi Dapur' }],
    people: [],
  };
}

const headingOf = (label: string, n: number) => LIST_COPY.groupCount(label, n);

describe('Tugas saya — schedule groups', () => {
  it('shows the non-empty groups in schedule order with the server counts', async () => {
    const c = counts({ overdue: 2, today: 1, week: 3, none: 1 });
    const html = await render('?', data('', { counts: c }));
    const shown = SCHEDULE_GROUPS.filter((g) => c.mine[g] > 0);
    const positions = shown.map((g) =>
      html.indexOf(headingOf(SCHEDULE_GROUP_LABELS[g], c.mine[g])),
    );
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(html).not.toContain(`${SCHEDULE_GROUP_LABELS.tomorrow} (`);
    expect(html).not.toContain(`${SCHEDULE_GROUP_LABELS.later} (`);
  });

  it('shows placeholder rows under a group heading while its tasks load', async () => {
    const html = await render('?', data('', { counts: counts({ today: 1 }) }));
    expect(html).toContain(headingOf(SCHEDULE_GROUP_LABELS.today, 1));
    expect(html).toContain(`aria-label="${LIST_COPY.loading}"`);
  });

  it('reports a group that fails to load, with a retry button, and leaves the other groups alone', async () => {
    const seeded = data('', { counts: counts({ today: 1, overdue: 1 }) });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, retryOnMount: false } },
    });
    const key = taskKeys.list({ ...seeded.seed.query, due: 'today' });
    client.setQueryData(key, { pages: [], pageParams: [] });
    client
      .getQueryCache()
      .find({ queryKey: key })
      ?.setState({
        data: undefined,
        status: 'error',
        error: new Error('boom'),
      });
    const html = await render('?', seeded, client);
    expect(html).toContain(LIST_COPY.loadFailed);
    expect(html).toContain(LIST_COPY.retry);
    // The overdue group still waits for its own tasks.
    expect(html).toContain(`aria-label="${LIST_COPY.loading}"`);
  });

  it('empty ④: says tasks assigned to you will appear and offers "Tugas baru"', async () => {
    const html = await render('?', data('', { counts: counts() }));
    expect(html).toContain(EMPTY_COPY.mineTitle);
    expect(html).toContain(EMPTY_COPY.mineHint);
    expect(html).toMatch(new RegExp(`href="${NEW_TASK_PATH}"[^>]*>[\\s\\S]*?${PAGE_COPY.create}`));
  });
});

describe('"+ Tugas baru" (caps.createTask, Q5)', () => {
  it('is a link to the task form when the server allows creating', async () => {
    const html = await render('?', data('', { counts: counts({ today: 1 }) }));
    expect(html).toContain(`href="${NEW_TASK_PATH}"`);
    expect(html).not.toContain(PAGE_COPY.createBlocked);
  });

  it('is turned off with the reason when the viewer is in no project yet', async () => {
    const html = await render('?', data('', { counts: counts(), create: 'none' }));
    expect(html).toContain(PAGE_COPY.createBlocked);
    expect(html).toMatch(/<button[^>]*disabled[^>]*aria-describedby="create-task-blocked"/);
    expect(html).not.toContain(`href="${NEW_TASK_PATH}"`);
  });

  it('is not shown at all to someone who only views projects (Pemantau, PM outside them, T-03)', async () => {
    const html = await render('?', data('', { counts: counts({ today: 1 }), create: 'viewer' }));
    expect(html).not.toContain(PAGE_COPY.create);
    expect(html).not.toContain(PAGE_COPY.createBlocked);
    expect(html).not.toContain(`href="${NEW_TASK_PATH}"`);
  });

  it('tells "only viewing" from "in no project" the way the task-new loader does', () => {
    expect(createTaskState(true, true)).toBe('allowed');
    expect(createTaskState(true, false)).toBe('allowed');
    expect(createTaskState(false, true)).toBe('viewer');
    expect(createTaskState(false, false)).toBe('none');
  });
});

describe('Semua tugas — table', () => {
  it('has the five columns and the task, with a card for small screens', async () => {
    const html = await render('?lingkup=semua', data('lingkup=semua', { items: [task()] }));
    const headers = [...html.matchAll(/<th(?:\s[^>]*)?>([\s\S]*?)<\/th>/g)].map((m) => m[1]);
    expect(headers).toEqual([
      LIST_COPY.colTask,
      LIST_COPY.colStatus,
      LIST_COPY.colAssignee,
      LIST_COPY.colDue,
      LIST_COPY.colPriority,
    ]);
    // Once in the table and once in the mobile card.
    expect(html.split('Pasang keramik dapur').length - 1).toBe(2);
  });

  it('puts the number and the phase under the title, in the row and in the card', async () => {
    const items = [task({ phase: { id: 'ph-1', name: 'Persiapan' } })];
    const html = await render('?lingkup=semua', data('lingkup=semua', { items }));
    // Once in the table and once in the mobile card, both times.
    expect(html.split(LIST_COPY.taskNumber(42)).length - 1).toBe(2);
    expect(html.split(`aria-label="${LIST_COPY.inPhase('Persiapan')}"`).length - 1).toBe(2);
  });

  it('says nothing matches a filter and offers to clear it', async () => {
    const search = 'lingkup=semua&prioritas=kritis';
    const html = await render(`?${search}`, data(search, { items: [] }));
    expect(html).toContain(EMPTY_COPY.filteredTitle);
    expect(html).toContain(EMPTY_COPY.resetFilters);
  });
});

describe('filters', () => {
  it('"Tugas saya" offers search, the scope toggle, status chips, Tenggat · Proyek · Prioritas and sort', async () => {
    const html = await render('?', data('', { counts: counts({ today: 1 }) }));
    for (const text of [
      FILTER_COPY.searchLabel,
      FILTER_COPY.scopeMine,
      FILTER_COPY.scopeAll,
      FILTER_COPY.statusActive,
      FILTER_COPY.statusTodo,
      FILTER_COPY.statusDoing,
      FILTER_COPY.statusDone,
      FILTER_COPY.statusCanceled,
      FILTER_COPY.dueLabel,
      FILTER_COPY.projectLabel,
      FILTER_COPY.priorityLabel,
      FILTER_COPY.sortLabel,
    ]) {
      expect(html).toContain(text);
    }
  });

  it('sizes the status chips, the scope toggle and the view switch like the other Teamify controls (QC-01)', async () => {
    const html = await render('?', data('', { counts: counts({ today: 1 }) }));
    const chips = html.match(/<[^>]*mantine-Chip-root"[^>]*>/g) ?? [];
    const toggle = html.match(/<[^>]*mantine-SegmentedControl-root"[^>]*>/g) ?? [];
    expect(chips).toHaveLength(5);
    expect(toggle).toHaveLength(2);
    for (const tag of [...chips, ...toggle]) expect(tag).not.toMatch(/data-size="(lg|xl)"/);
  });

  it('"Tugas saya" has no Orang filter, since every task there is already mine', async () => {
    const html = await render('?', data('', { counts: counts({ today: 1 }) }));
    expect(html).not.toContain(FILTER_COPY.personLabel);
  });

  it('"Semua tugas" adds the Orang filter', async () => {
    const html = await render('?lingkup=semua', data('lingkup=semua', { items: [] }));
    expect(html).toContain(FILTER_COPY.personLabel);
  });

  it('the Orang filter names the person in ?orang= that the loader sent along (T-06)', async () => {
    const page = { ...data('lingkup=semua&orang=u-7', { items: [] }) };
    page.people = [{ value: 'u-7', label: 'Yanto Teman' }];
    const html = await render('?lingkup=semua&orang=u-7', page);
    expect(html).toMatch(/<input[^>]*value="Yanto Teman"/);
  });

  it('offers the Tenggat filter for open statuses only, since finished tasks have no due group', async () => {
    for (const search of ['status=belum', 'status=dikerjakan', 'lingkup=semua']) {
      const html = await render(`?${search}`, data(search, { items: [] }));
      expect(html).toMatch(new RegExp(`<label[^>]*>${FILTER_COPY.dueLabel}</label>`));
    }
    for (const search of ['status=selesai', 'status=dibatalkan']) {
      const html = await render(`?${search}`, data(search, { items: [] }));
      expect(html).not.toMatch(new RegExp(`<label[^>]*>${FILTER_COPY.dueLabel}</label>`));
    }
  });

  it('search tells people they can type a task number', async () => {
    const html = await render('?', data('', { counts: counts({ today: 1 }) }));
    expect(html).toContain('#12');
  });

  it.each(['?', '?lingkup=semua'])(
    '%s offers Tabel / Kanban / Gantt but no CSV or Tag filter',
    async (search) => {
      const html = await render(search, data(search.slice(1), { counts: counts(), items: [] }));
      expect(html).toContain(`aria-label="${TASK_VIEW_COPY.label}"`);
      for (const view of [TASK_VIEW_COPY.tabel, TASK_VIEW_COPY.kanban, TASK_VIEW_COPY.gantt]) {
        expect(html).toContain(view);
      }
      expect(html).not.toMatch(/Papan|CSV|Unduh|Impor|\bTag\b/);
    },
  );
});

describe('one due date, one status', () => {
  it('shows tasks of a due group as a flat list instead of schedule groups', async () => {
    const search = 'tenggat=terlambat';
    const html = await render(
      `?${search}`,
      data(search, { counts: counts({ overdue: 1 }), items: [task({ labels: ['overdue'] })] }),
    );
    expect(html).toContain('Pasang keramik dapur');
    expect(html).toContain(`<table`);
    expect(html).not.toContain(headingOf(SCHEDULE_GROUP_LABELS.overdue, 1));
  });

  it('says no task matches when a due date or single status leaves nothing, and offers to clear it', async () => {
    for (const search of ['tenggat=besok', 'status=dikerjakan']) {
      const html = await render(`?${search}`, data(search, { items: [] }));
      expect(html).toContain(EMPTY_COPY.filteredTitle);
      expect(html).toContain(EMPTY_COPY.resetFilters);
      expect(html).not.toContain(EMPTY_COPY.mineTitle);
    }
  });
});

describe('loading and errors', () => {
  it('shows placeholder rows, not a lone spinner, while the first page loads', async () => {
    const search = 'lingkup=semua';
    const html = await render(`?${search}`, {
      ...data(search),
      seed: { ...data(search).seed, first: null },
    });
    expect(html).toContain(`aria-label="${LIST_COPY.loading}"`);
    expect(html).toContain('aria-busy="true"');
  });

  it('shows what failed and a retry button when the list cannot load', async () => {
    const search = 'lingkup=semua';
    const seeded = data(search);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, retryOnMount: false } },
    });
    const query = { ...seeded.seed.query, page: 1 };
    client.setQueryData(taskKeys.page(query), { items: [], nextCursor: null, caps: {} });
    client
      .getQueryCache()
      .find({ queryKey: taskKeys.page(query) })
      ?.setState({
        data: undefined,
        status: 'error',
        error: new Error('boom'),
      });
    const html = await render(
      `?${search}`,
      { ...seeded, seed: { ...seeded.seed, first: null } },
      client,
    );
    expect(html).toContain(LIST_COPY.loadFailed);
    expect(html).toContain(LIST_COPY.retry);
  });

  it('numbers the table pages once more than 20 tasks match, with the range text', async () => {
    const search = 'lingkup=semua';
    const rows = Array.from({ length: TASK_TABLE_PAGE_SIZE }, (_, i) => task({ id: `t-${i}` }));
    const seeded = data(search, { items: rows });
    const first = {
      ...seeded.seed.first,
      items: rows,
      nextCursor: null,
      caps: {},
      total: 45,
      page: 1,
    };
    const html = await render(`?${search}`, { ...seeded, seed: { ...seeded.seed, first } });
    expect(html).toContain(PAGINATION_COPY.range(1, 20, 45, 'tugas'));
    expect(html).toContain(`aria-label="${PAGINATION_COPY.page(3)}"`);
    expect(html).not.toContain(PAGINATION_COPY.page(4));
  });

  it('shows no pager while every task fits on one page', async () => {
    const search = 'lingkup=semua';
    const html = await render(`?${search}`, data(search, { items: [task()] }));
    expect(html).toContain('Pasang keramik dapur');
    expect(html).not.toContain(PAGINATION_COPY.label);
  });
});
