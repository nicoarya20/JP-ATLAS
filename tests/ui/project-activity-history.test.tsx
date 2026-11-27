/** H-B12: the full activity history page body, its kind filter and the link from the Ringkasan card. */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import type { ActivityItemDto } from '@server/project/project-activity.dto';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import { ActivityHistory } from '../../app/components/projects/history/ActivityHistory';
import { HISTORY_COPY } from '../../app/components/projects/history/history.copy';
import {
  historyHref,
  kindOf,
  parseHistorySlug,
} from '../../app/components/projects/history/history-kind';
import { ActivityCard } from '../../app/components/projects/summary/ActivityCard';

const CLOCK = { now: Date.parse('2026-10-07T03:00:00.000Z'), timeZone: 'UTC' }; // test-only

async function render(node: ReactNode): Promise<string> {
  const handler = createStaticHandler([
    { id: 'root', path: '/', loader: () => ({ clock: CLOCK }), Component: () => node },
  ]);
  const context = await handler.query(new Request('http://x/'));
  if (context instanceof Response) throw new Error(`Unexpected redirect ${context.status}`);
  const router = createStaticRouter(handler.dataRoutes, context);
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <MantineProvider>
        <StaticRouterProvider router={router} context={context} hydrate={false} />
      </MantineProvider>
    </QueryClientProvider>,
  );
}

const item = (id: string, text: string): ActivityItemDto => ({
  id,
  source: 'project',
  taskNumber: null,
  action: 'updated',
  text,
  actorId: 'u-1',
  actorName: 'Dodi',
  createdAt: '2026-10-06T08:30:00.000Z',
});

const page = (over: Partial<Parameters<typeof ActivityHistory>[0]> = {}) =>
  render(
    <ActivityHistory
      projectId="p-1"
      slug="semua"
      onSlug={() => undefined}
      items={[item('a1', 'Dodi mengubah keterangan proyek')]}
      hasMore={false}
      loadingMore={false}
      failed={false}
      onMore={() => undefined}
      {...over}
    />,
  );

describe('history filter in the URL', () => {
  it('reads ?jenis= and falls back to "semua" for anything unknown', () => {
    expect(parseHistorySlug(new URLSearchParams('jenis=anggota'))).toBe('anggota');
    expect(parseHistorySlug(new URLSearchParams('jenis=tugas'))).toBe('tugas');
    expect(parseHistorySlug(new URLSearchParams('jenis=komentar'))).toBe('semua');
    expect(parseHistorySlug(new URLSearchParams())).toBe('semua');
  });

  it('maps slugs to the API kinds', () => {
    expect([kindOf('semua'), kindOf('proyek'), kindOf('tugas'), kindOf('anggota')]).toEqual([
      'all',
      'project',
      'tasks',
      'members',
    ]);
  });

  it('builds the page address', () => {
    expect(historyHref('p-1')).toBe('/app/projects/p-1/activity');
    expect(historyHref('p-1', 'anggota')).toBe('/app/projects/p-1/activity?jenis=anggota');
  });
});

describe('ActivityHistory', () => {
  it('shows each row in the desktop table and as a phone card, with the three filters', async () => {
    const html = await page();
    expect(html).toContain(HISTORY_COPY.title);
    expect(html).toContain('<table');
    expect(html.split('Dodi mengubah keterangan proyek')).toHaveLength(3); // table + card
    for (const label of Object.values(HISTORY_COPY.kinds)) {
      expect(html).toContain(label.replace('&', '&amp;'));
    }
    expect(html).not.toContain(HISTORY_COPY.more);
  });

  it('offers "Muat lebih banyak" while there are older rows, and "Coba lagi" after a failure', async () => {
    expect(await page({ hasMore: true })).toContain(HISTORY_COPY.more);
    const failed = await page({ failed: true });
    expect(failed).toContain(HISTORY_COPY.failed);
    expect(failed).toContain(HISTORY_COPY.retry);
  });

  it('says so when the project has no activity yet', async () => {
    const html = await page({ items: [] });
    expect(html).toContain(HISTORY_COPY.empty);
    expect(html).not.toContain('<table');
    expect(html).not.toContain(HISTORY_COPY.showAll);
  });

  it('offers "Tampilkan semua" when a filter matches nothing', async () => {
    const html = await page({ items: [], slug: 'anggota' });
    expect(html).toContain(HISTORY_COPY.emptyFiltered);
    expect(html).toContain(HISTORY_COPY.showAll);
    expect(html).toContain('href="/app/projects/p-1/activity"');
  });
});

describe('Ringkasan activity card', () => {
  it('links to the full history', async () => {
    const html = await render(
      <ActivityCard projectId="p-1" first={{ items: [item('a1', 'x')], nextCursor: null }} />,
    );
    expect(html).toContain(HISTORY_COPY.seeAll);
    expect(html).toContain('href="/app/projects/p-1/activity"');
  });
});

describe('task rows in the history (H-I3)', () => {
  it('offers the Tugas filter and links a task row to its task', async () => {
    const html = await page({
      items: [
        {
          ...item('t1', 'Dodi menyelesaikan "Pasang keramik"'),
          source: 'task',
          action: 'completed',
          taskNumber: 42,
        },
      ],
    });
    expect(html).toContain(HISTORY_COPY.kinds.tugas);
    expect(html).toMatch(/<a [^>]*href="\/app\/tasks\/42"[^>]*>/);
    expect(html).toContain(HISTORY_COPY.openTask(42));
  });

  it('keeps a project row as plain text', async () => {
    expect(await page()).not.toContain('/app/tasks/');
  });
});
