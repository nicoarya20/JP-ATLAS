import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { PROJECT_STATUSES, type ProjectStatus } from '@server/pm/enums';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import {
  isReadOnly,
  ProjectHeader,
  type ProjectHeaderData,
} from '../../app/components/projects/ProjectHeader';
import { BANNER_COPY, HEADER_COPY, LABEL_LEAD } from '../../app/components/projects/projects.copy';
import { READY_COPY, READY_LABEL } from '../../app/components/projects/ready-to-close';
import {
  BADGE_COPY,
  EXTEND_COPY,
  OVERRIDE_COPY,
  REASON_LINE_COPY,
} from '../../app/components/projects/summary/summary.copy';
import { CONDITION_LABELS, PROJECT_STATUS_LABELS } from '../../app/lib/pm-labels';

const TODAY = '2026-10-07'; // test-only
const CLOCK = { now: Date.parse('2026-10-07T03:00:00.000Z'), timeZone: 'UTC' }; // test-only

/** Renders under a data router whose root loader supplies the clock, like the real app (DateText needs it). */
async function render(node: ReactNode): Promise<string> {
  const handler = createStaticHandler([
    { id: 'root', path: '/', loader: () => ({ clock: CLOCK }), Component: () => node },
  ]);
  const context = await handler.query(new Request('http://x/'));
  if (context instanceof Response) throw new Error(`Unexpected redirect ${context.status}`);
  const router = createStaticRouter(handler.dataRoutes, context);
  const client = new QueryClient();
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MantineProvider>
        <StaticRouterProvider router={router} context={context} hydrate={false} />
      </MantineProvider>
    </QueryClientProvider>,
  );
}

const project = (over: Partial<ProjectHeaderData> = {}): ProjectHeaderData => ({
  id: 'p-1',
  name: 'Renovasi Dapur',
  status: 'active',
  condition: { level: 'at_risk', reason: '1 tugas penting terlambat' },
  lead: { id: 'u-1', name: 'Dodi' },
  dueDate: '2026-10-31',
  can: { update: true, createTask: true },
  taskCounts: { active: 5, overdue: 0, live: 6 },
  extensionCount: 0,
  conditionOverride: null,
  progress: { done: 1, total: 6, percent: 17 },
  ...over,
});
const header = (over: Partial<ProjectHeaderData> = {}) =>
  render(<ProjectHeader project={project(over)} today={TODAY} />);

describe('ProjectHeader', () => {
  it('shows name, status, lead under LABEL_LEAD and the due date', async () => {
    const html = await header();
    expect(html).toContain('Renovasi Dapur');
    expect(html).toContain(PROJECT_STATUS_LABELS.active.label);
    expect(html).toContain(`${LABEL_LEAD}:`);
    expect(html).toContain('Dodi');
    expect(html).toContain('31 Okt 2026');
  });

  it.each([...PROJECT_STATUSES])('has no Diperpanjang badge without extensions (%s)', async (s) => {
    expect(await header({ status: s })).not.toContain('Diperpanjang');
  });

  it.each(['draft', 'active', 'on_hold'] as ProjectStatus[])(
    'offers Perpanjang tenggat to a manager of a %s project that has a due date',
    async (status) => {
      expect(await header({ status })).toContain(EXTEND_COPY.open);
    },
  );

  it.each(['completed', 'canceled'] as ProjectStatus[])(
    'does not offer Perpanjang tenggat on a %s project',
    async (status) => {
      expect(await header({ status })).not.toContain(EXTEND_COPY.open);
    },
  );

  it('offers Perpanjang tenggat only when the server says the viewer manages the project', async () => {
    for (const can of [
      { update: 'NOT_MANAGER', createTask: true },
      { createTask: true },
      {},
    ] as const) {
      expect(await header({ can })).not.toContain(EXTEND_COPY.open);
    }
    expect(await header({ can: { update: true } })).toContain(EXTEND_COPY.open);
  });

  it('has nothing to extend without a due date', async () => {
    expect(await header({ dueDate: null })).not.toContain(EXTEND_COPY.open);
  });

  it('shows the Diperpanjang ×N badge next to the due date once it was moved', async () => {
    const html = await header({ extensionCount: 2 });
    expect(html).toContain(BADGE_COPY.label(2));
    expect(html.indexOf('31 Okt 2026')).toBeLessThan(html.indexOf(BADGE_COPY.label(2)));
  });

  it('puts the reason in a "Kenapa:" line, only while there is a condition to explain', async () => {
    const html = await header();
    expect(html).toContain(`${REASON_LINE_COPY.why}: 1 tugas penting terlambat`);
    expect(await header({ condition: { level: 'on_track', reason: null } })).not.toContain(
      `${REASON_LINE_COPY.why}:`,
    );
    expect(await header({ condition: null })).not.toContain(`${REASON_LINE_COPY.why}:`);
  });

  it('says when the condition was set by hand, and by whom', async () => {
    const html = await header({
      condition: { level: 'off_track', reason: 'Vendor batal' },
      conditionOverride: { setByName: 'Nico' } as ProjectHeaderData['conditionOverride'],
    });
    expect(html).toContain(`${REASON_LINE_COPY.why}: Vendor batal`);
    expect(html).toContain(OVERRIDE_COPY.badge('Nico'));
    expect(await header()).not.toContain('diatur manual');
  });

  it('shows the condition and its reason while the project runs', async () => {
    const html = await header();
    expect(html).toContain(CONDITION_LABELS.at_risk.label);
    expect(html).toContain('1 tugas penting terlambat');
  });

  it.each(PROJECT_STATUSES.filter((s) => s !== 'active'))(
    'hides the condition when the status is %s',
    async (status) => {
      const html = await header({ status });
      expect(html).not.toContain(CONDITION_LABELS.at_risk.label);
      expect(html).not.toContain('1 tugas penting terlambat');
    },
  );

  it('links back to the project list, for everyone who can open the project', async () => {
    for (const can of [
      { update: true, createTask: true },
      { update: 'NOT_MANAGER', createTask: true },
      { createTask: true },
    ] as const) {
      const html = await header({ can });
      expect(html).toContain(HEADER_COPY.back);
      expect(html).toMatch(/<a [^>]*href="\/app\/projects"[^>]*>/);
    }
  });

  it('puts the way back before the title, so it is the first thing a reader reaches', async () => {
    const html = await header();
    expect(html.indexOf(HEADER_COPY.back)).toBeGreaterThan(-1);
    expect(html.indexOf(HEADER_COPY.back)).toBeLessThan(html.indexOf('Renovasi Dapur'));
  });

  it('offers the ⋯ menu only when the server allows editing', async () => {
    expect(await header()).toContain(`aria-label="${HEADER_COPY.menuLabel}"`);
    expect(await header({ can: { update: 'NOT_MANAGER', createTask: true } })).not.toContain(
      HEADER_COPY.menuLabel,
    );
    expect(await header({ can: { createTask: true } })).not.toContain(HEADER_COPY.menuLabel);
  });

  it('opens the ⋯ menu for Hapus proyek only when can.trash is true (not a Member-manager)', async () => {
    const pm = await header({ can: { update: 'NOT_MANAGER', trash: true, createTask: true } });
    expect(pm).toContain(`aria-label="${HEADER_COPY.menuLabel}"`);
    const memberManager = await header({
      can: { update: 'NOT_MANAGER', trash: 'ROLE_CANNOT_TRASH', createTask: true },
    });
    expect(memberManager).not.toContain(HEADER_COPY.menuLabel);
  });

  it('says when there is no lead or no due date', async () => {
    const html = await header({ lead: null, dueDate: null });
    expect(html).toContain(HEADER_COPY.noLead);
    expect(html).toContain(HEADER_COPY.noDue);
  });

  it.each(['completed', 'canceled', 'on_hold'] as ProjectStatus[])(
    'shows the Q12 note for a %s project',
    async (status) => {
      const note = BANNER_COPY.closed(PROJECT_STATUS_LABELS[status].label);
      expect(note).toMatch(/^Proyek ini sudah [a-z]+\. Tugas baru tetap boleh ditambahkan\.$/);
      expect(await header({ status })).toContain(note);
    },
  );

  it.each(['draft', 'active'] as ProjectStatus[])(
    'has no Q12 note for a %s project',
    async (status) => {
      expect(await header({ status })).not.toContain('Tugas baru tetap boleh ditambahkan');
    },
  );

  it('tells watchers and non-member PMs they can only look', async () => {
    const watcher = { can: { update: 'NOT_MANAGER', createTask: 'NOT_MEMBER' } } as const;
    expect(isReadOnly(watcher)).toBe(true);
    expect(await header(watcher)).toContain(BANNER_COPY.readOnly);
    expect(isReadOnly({ can: {} })).toBe(true);
    expect(await header()).not.toContain(BANNER_COPY.readOnly);
    expect(isReadOnly({ can: { createTask: true } })).toBe(false);
  });

  describe('a running project whose every task is done (H-I5)', () => {
    const late = {
      condition: { level: 'off_track', reason: 'Tenggat lewat 3 hari' },
      dueDate: '2026-10-04',
      progress: { done: 6, total: 6, percent: 100 },
    } as const;

    it('suggests marking it Selesai instead of showing Terlambat and Perpanjang tenggat', async () => {
      const html = await header(late);
      expect(html).toContain(READY_COPY.hint);
      expect(html).toContain(READY_COPY.action);
      expect(html).not.toContain(CONDITION_LABELS.off_track.label);
      expect(html).not.toContain('Tenggat lewat 3 hari');
      expect(html).not.toContain(EXTEND_COPY.open);
      // The date stays factual, but is no longer painted as a lateness alarm.
      expect(html).toMatch(/<time [^>]*>4 Okt 2026 · terlambat 3 hari<\/time>/);
      expect(html).not.toMatch(/<time [^>]*danger/);
    });

    it('shows the hint without the button to a viewer who cannot change the status', async () => {
      const html = await header({ ...late, can: { update: 'NOT_MANAGER', createTask: true } });
      expect(html).toContain(READY_COPY.hint);
      expect(html).not.toContain(`>${READY_COPY.action}<`);
    });

    it('keeps the condition when a task is still open, or there are no tasks', async () => {
      const open = await header({ ...late, progress: { done: 5, total: 6, percent: 83 } });
      expect(open).toContain(CONDITION_LABELS.off_track.label);
      expect(open).toContain(EXTEND_COPY.open);
      expect(open).not.toContain(READY_COPY.hint);
      const empty = await header({ ...late, progress: { done: 0, total: 0, percent: null } });
      expect(empty).toContain(CONDITION_LABELS.off_track.label);
      expect(empty).not.toContain(READY_COPY.hint);
    });

    it.each(PROJECT_STATUSES.filter((s) => s !== 'active'))(
      'has no suggestion for a %s project',
      async (status) => {
        expect(await header({ ...late, status })).not.toContain(READY_COPY.hint);
      },
    );

    it('names the badge in words, not colour alone', () => {
      expect(READY_LABEL.label).toBe('Siap ditutup');
    });
  });
});
