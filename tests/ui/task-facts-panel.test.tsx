/**
 * Facts panel of the task detail (audit D-01..D-03): project, phase, who, start, due, kind and
 * creator as a definition list; phase and start only when set; a removed creator is named as such.
 */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import { type TaskFactsData, TaskFactsPanel } from '../../app/components/tasks/TaskFactsPanel';
import { DETAIL_COPY } from '../../app/components/tasks/tasks.copy';

const TODAY = '2026-10-07'; // test-only
const CLOCK = { now: Date.parse('2026-10-07T03:00:00.000Z'), timeZone: 'UTC' }; // test-only

async function render(node: ReactNode): Promise<string> {
  const handler = createStaticHandler([
    { id: 'root', path: '/', loader: () => ({ clock: CLOCK }), Component: () => node },
  ]);
  const context = await handler.query(new Request('http://x/'));
  if (context instanceof Response) throw new Error(`Unexpected redirect ${context.status}`);
  const router = createStaticRouter(handler.dataRoutes, context);
  return renderToStaticMarkup(
    <MantineProvider>
      <StaticRouterProvider router={router} context={context} hydrate={false} />
    </MantineProvider>,
  );
}

const task = (over: Partial<TaskFactsData> = {}): TaskFactsData => ({
  status: 'todo',
  dueDate: '2026-10-05',
  startDate: null,
  assignee: { id: 'u-1', name: 'Dodi' },
  creator: { id: 'u-2', name: 'Nico' },
  project: { id: 'p-1', name: 'Renovasi Dapur', status: 'active' },
  phase: null,
  kind: { id: 'k-1', name: 'Pekerjaan', baseKind: 'task' },
  ...over,
});
const panel = (over: Partial<TaskFactsData> = {}) =>
  render(<TaskFactsPanel task={task(over)} today={TODAY} />);
/** The `<dt>` texts in order. */
const terms = (html: string) => [...html.matchAll(/<dt[^>]*>([^<]*)<\/dt>/g)].map((m) => m[1]);

describe('TaskFactsPanel', () => {
  it('lists project, who, due, kind and creator, with the project linked', async () => {
    const html = await panel();
    expect(html).toContain(`aria-label="${DETAIL_COPY.factsLabel}"`);
    expect(terms(html)).toEqual([
      DETAIL_COPY.project,
      DETAIL_COPY.assignee,
      DETAIL_COPY.due,
      DETAIL_COPY.kind,
      DETAIL_COPY.creator,
    ]);
    expect(html).toContain('href="/app/projects/p-1"');
    expect(html).toContain('Renovasi Dapur');
    expect(html).toContain('Dodi');
    expect(html).toContain('terlambat 2 hari');
    expect(html).toContain('Pekerjaan');
    expect(html).toContain('Nico');
  });

  it('names a missing assignee and due date in words', async () => {
    const html = await panel({ assignee: null, dueDate: null });
    expect(html).toContain(DETAIL_COPY.noAssignee);
    expect(html).toContain(DETAIL_COPY.noDue);
  });

  it('says "Pengguna dihapus" when the creator account is gone (D-02)', async () => {
    const html = await panel({ creator: null });
    expect(html).toContain(DETAIL_COPY.deletedUser);
    expect(DETAIL_COPY.deletedUser).toBe('Pengguna dihapus');
  });

  it('shows Tahapan as a link to the Tahapan tab and Mulai, only when set (D-03)', async () => {
    const bare = await panel();
    expect(terms(bare)).not.toContain(DETAIL_COPY.phase);
    expect(terms(bare)).not.toContain(DETAIL_COPY.start);

    const html = await panel({ phase: { id: 'ph-1', name: 'Pondasi' }, startDate: '2026-10-01' });
    expect(terms(html)).toEqual([
      DETAIL_COPY.project,
      DETAIL_COPY.phase,
      DETAIL_COPY.assignee,
      DETAIL_COPY.start,
      DETAIL_COPY.due,
      DETAIL_COPY.kind,
      DETAIL_COPY.creator,
    ]);
    expect(html).toMatch(/href="\/app\/projects\/p-1\/phases"[^>]*>Pondasi</);
    expect(html).toContain('dateTime="2026-10-01"');
    expect(html).toContain('1 Okt 2026');
  });

  it('never warns "terlambat" in red for a finished task', async () => {
    const late = await panel();
    const done = await panel({ status: 'done' });
    expect(late).toContain('terlambat 2 hari');
    expect(done).toContain('terlambat 2 hari');
    // Only the open task's due date carries a colour (the danger role).
    const tinted = /<time[^>]*color:[^>]*>/;
    expect(late).toMatch(tinted);
    expect(done).not.toMatch(tinted);
  });
});
