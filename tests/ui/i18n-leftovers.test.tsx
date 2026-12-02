/** Component-level leftovers of the English QA pass: English for 'en', unchanged Indonesian for 'id'. */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { HomeAskData } from '../../app/components/home/HomeAskData';
import { GanttLegend } from '../../app/components/projects/GanttHeader';
import { layoutGantt } from '../../app/components/projects/gantt-layout';
import { ThemeToggle } from '../../app/components/ThemeToggle';
import { KanbanCard } from '../../app/components/tasks/kanban/KanbanCard';
import { taskColumns } from '../../app/components/tasks/TaskTable';
import { taskCopy } from '../../app/components/tasks/task-copy';
import { LocaleProvider } from '../../app/i18n';
import type { Locale } from '../../app/i18n/types';
import type { TaskListItem } from '../../app/lib/tasks-api';
import { render as renderWithRouter } from '../app/event-detail.fixtures';

const html = (node: ReactNode, locale: Locale) =>
  renderToStaticMarkup(
    <LocaleProvider locale={locale}>
      <MantineProvider>
        <MemoryRouter>{node}</MemoryRouter>
      </MantineProvider>
    </LocaleProvider>,
  );

describe('theme toggle and route progress labels', () => {
  it('reads each language', () => {
    expect(html(<ThemeToggle collapsed />, 'id')).toContain('aria-label="Ganti ke mode terang"');
    expect(html(<ThemeToggle collapsed />, 'id')).toContain('aria-label="Ganti ke mode gelap"');
    const en = html(<ThemeToggle collapsed />, 'en');
    expect(en).toContain('aria-label="Switch to light mode"');
    expect(en).toContain('aria-label="Switch to dark mode"');
    expect(en).not.toContain('Ganti ke');
    expect(html(<ThemeToggle />, 'en')).toContain('Light mode');
  });
});

describe('Gantt legend', () => {
  it('names the conditions in the page language', () => {
    const layout = layoutGantt(
      [{ id: 'a', startDate: '2026-11-01', dueDate: '2026-11-20' }],
      '2026-11-10',
    );
    expect(html(<GanttLegend layout={layout} today="2026-11-10" />, 'id')).toContain('Lancar');
    const en = html(<GanttLegend layout={layout} today="2026-11-10" />, 'en');
    expect(en).toContain('On track');
    expect(en).not.toContain('Lancar');
  });
});

describe('built-in task type name', () => {
  const task = {
    id: 't1',
    kind: { id: 'k1', name: 'Tugas', baseKind: 'task' },
  } as never;

  it('is translated in the table column', () => {
    const cell = (locale: Locale) => {
      const col = taskColumns(true, taskCopy(locale).LIST_COPY, locale).find(
        (c) => c.key === 'kind',
      );
      return html(col?.cell(task), locale);
    };
    expect(cell('id')).toContain('Tugas');
    expect(cell('en')).toContain('Task');
    expect(cell('en')).not.toContain('Tugas');
  });

  it('is translated in the Kanban card badge and its aria-label', async () => {
    const card: TaskListItem = {
      id: 't1',
      number: 1,
      title: 'Judul',
      status: 'todo',
      priority: 'medium',
      dueDate: null,
      startDate: null,
      assignee: null,
      project: { id: 'p-1', name: 'Proyek', status: 'active' },
      phase: null,
      kind: { id: 'k1', name: 'Tugas', baseKind: 'task' },
      labels: [],
      checklist: { done: 0, total: 0 },
      primary: null,
      can: {},
    };
    const inLocale = (locale: Locale) =>
      renderWithRouter(
        <LocaleProvider locale={locale}>
          <KanbanCard task={card} withProject={false} />
        </LocaleProvider>,
      );
    expect(await inLocale('id')).toContain('aria-label="Jenis: Tugas"');
    const en = await inLocale('en');
    expect(en).toContain('aria-label="Type: Task"');
  });
});

describe('Ask Data chips', () => {
  const widget = {
    ok: true,
    data: [
      {
        key: 'stalled',
        question: 'Which task has been overdue the longest?',
        answer: 'x',
        bars: [],
      },
    ],
  } as never;

  it('lets a long question wrap instead of being cut off', () => {
    const out = html(
      <HomeAskData widget={widget} retry={{ onRetry: () => {}, retrying: false }} />,
      'en',
    );
    expect(out).toContain('Which task has been overdue the longest?');
    expect(out).toContain('white-space:normal');
  });
});
