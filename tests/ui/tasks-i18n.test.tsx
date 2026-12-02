/** Task screens in both languages: English for 'en', the unchanged Indonesian for 'id' (and without a provider). */
import { afterEach, describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { rowDateText } from '../../app/components/tasks/gantt/TaskGanttRow';
import { ticksFor } from '../../app/components/tasks/gantt/task-gantt-scale';
import { TaskEmpty } from '../../app/components/tasks/TaskEmpty';
import { cancelNote, TaskStatusBanner } from '../../app/components/tasks/TaskStatusBanner';
import { taskColumns } from '../../app/components/tasks/TaskTable';
import { TaskViewSwitch } from '../../app/components/tasks/TaskViewSwitch';
import { taskCopy } from '../../app/components/tasks/task-copy';
import {
  newTaskValues,
  quickDueLabels,
  taskFieldErrors,
  validateTask,
} from '../../app/components/tasks/task-form';
import { activityDetail, activityText } from '../../app/components/tasks/task-timeline';
import { LocaleProvider } from '../../app/i18n';
import { setActiveLocale } from '../../app/i18n/active';
import type { Locale } from '../../app/i18n/types';
import { ApiError } from '../../app/lib/http';
import { taskErrorMessage, withTaskMessage } from '../../app/lib/tasks-api';
import { TASK_WRITE_MESSAGES } from '../../server/task/task.limits';

afterEach(() => setActiveLocale('id'));

const render = (node: ReactNode, locale?: Locale) => {
  const page = (
    <MantineProvider>
      <MemoryRouter>{node}</MemoryRouter>
    </MantineProvider>
  );
  return renderToStaticMarkup(
    locale ? <LocaleProvider locale={locale}>{page}</LocaleProvider> : page,
  );
};

type Activity = Parameters<typeof activityText>[0];
const activity = (action: string, payload: unknown = {}) =>
  ({
    kind: 'activity',
    id: 'a',
    at: '2026-10-06T03:00:00.000Z',
    author: { id: 'u', name: 'Sari' },
    action,
    payload,
  }) as Activity;

describe('task components', () => {
  const noop = () => {};
  it('TaskEmpty reads English for en and Indonesian otherwise', () => {
    const node = <TaskEmpty variant="mine" filtered={false} onResetFilters={noop} createTo="/x" />;
    const en = render(node, 'en');
    expect(en).toContain('You have no tasks yet.');
    expect(en).toContain('New task');
    expect(en).not.toContain('Belum ada tugas');
    for (const html of [render(node, 'id'), render(node)]) {
      expect(html).toContain('Belum ada tugas untuk Anda.');
      expect(html).toContain('Tugas baru');
    }
    expect(render(<TaskEmpty variant="all" filtered onResetFilters={noop} />, 'en')).toContain(
      'Clear filters',
    );
  });

  it('TaskViewSwitch labels the views', () => {
    const node = <TaskViewSwitch value="tabel" onChange={noop} />;
    const en = render(node, 'en');
    expect(en).toContain('Table');
    expect(en).toContain('Choose task view');
    expect(render(node, 'id')).toContain('Pilih tampilan tugas');
  });

  it('TaskStatusBanner words the closed project and the cancel reason per language', () => {
    const task = {
      status: 'canceled',
      project: { id: 'p', name: 'P', status: 'on_hold' },
      cancel: { category: 'duplicate', note: 'twice' },
    } as unknown as Parameters<typeof TaskStatusBanner>[0]['task'];
    const en = render(<TaskStatusBanner task={task} />, 'en');
    expect(en).toContain('Reason for canceling');
    expect(en).toContain('Duplicate task — twice');
    expect(en).toContain('This project is on hold. You can still add new tasks.');
    const id = render(<TaskStatusBanner task={task} />, 'id');
    expect(id).toContain('Tugas dobel — twice');
    expect(id).toContain('Proyek ini sudah ditunda. Tugas baru tetap boleh ditambahkan.');
    expect(cancelNote(task)).toBe('Tugas dobel — twice');
  });
});

describe('task wording helpers', () => {
  it('Gantt columns are named in the language of the page', () => {
    const first = 20_000; // test-only: a Monday-aligned day number is not needed here
    const id = ticksFor('month', first, first + 90).map((t) => t.label);
    const en = ticksFor('month', first, first + 90, 'en').map((t) => t.label);
    expect(id[0]).toMatch(/^[A-Z][a-z]{2} \d{4}$/);
    expect(id).not.toEqual(en);
    expect(en.join(' ')).toMatch(/Oct|Nov|Dec|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep/);
  });

  it('table columns are headed in the language asked for, Indonesian by default', () => {
    expect(taskColumns(true).map((c) => c.header)).toEqual([
      'Tugas',
      'Jenis',
      'Status',
      'Mengerjakan',
      'Tenggat',
      'Prioritas',
    ]);
    expect(taskColumns(true, taskCopy('en').LIST_COPY).map((c) => c.header)).toEqual([
      'Task',
      'Type',
      'Status',
      'Assignee',
      'Due date',
      'Priority',
    ]);
  });

  it('activity sentences follow the language, dates and priorities included', () => {
    const due = activity('due_date_changed', { from: '2026-10-08', to: '2026-10-09' });
    expect(activityText(due)).toBe('mengubah tenggat dari 8 Okt 2026 ke 9 Okt 2026');
    expect(activityText(due, 'en')).toBe('changed the due date from 8 Oct 2026 to 9 Oct 2026');
    const prio = activity('priority_changed', { from: 'medium', to: 'high' });
    expect(activityText(prio)).toBe('mengubah prioritas dari Sedang ke Tinggi');
    expect(activityText(prio, 'en')).toBe('changed the priority from Medium to High');
    expect(activityText(activity('trashed'), 'en')).toBe('moved this task to the Trash');
    expect(activityDetail(activity('canceled', { category: 'other', note: 'x' }), 'en')).toBe(
      'Other — x',
    );
  });

  it('Gantt row dates use the language', () => {
    const row = { kind: 'bar', startDate: '2026-10-08', dueDate: '2026-10-09' } as Parameters<
      typeof rowDateText
    >[0];
    expect(rowDateText(row)).toBe('8 Okt 2026 – 9 Okt 2026');
    expect(rowDateText(row, taskCopy('en').TASK_GANTT_COPY, 'en')).toBe('8 Oct 2026 – 9 Oct 2026');
  });

  it('form checks and quick due buttons speak English on request', () => {
    const empty = newTaskValues('p', null);
    expect(validateTask(empty).title).toBe('Judul tugas belum diisi.');
    expect(validateTask(empty, 'en').title).toBe('Enter a task title.');
    expect(validateTask(empty, 'en').projectId).toBeUndefined();
    expect(quickDueLabels('en').nextWeek).toBe('Next week');
    expect(quickDueLabels().nextWeek).toBe('Minggu depan');
  });

  it('a service refusal keeps its field and is shown in English', () => {
    const err = new ApiError({
      status: 422,
      code: 'VALIDATION',
      message: TASK_WRITE_MESSAGES.emptyTitle,
    });
    expect(taskFieldErrors(err, 'id')).toEqual({ title: 'Judul tugas belum diisi.' });
    expect(taskFieldErrors(err, 'en')).toEqual({ title: 'Enter a task title.' });
  });

  it('task error codes use the task wording in each language', () => {
    const conflict = new ApiError({ status: 409, code: 'STATE_CONFLICT', message: 'x' });
    expect(taskErrorMessage(conflict, 'id')).toBe('Tugas ini baru saja diubah orang lain.');
    expect(taskErrorMessage(conflict, 'en')).toBe('Someone else just changed this task.');
    const reason = new ApiError({ status: 422, code: 'REASON_REQUIRED', message: 'x' });
    expect((withTaskMessage(reason, 'en') as ApiError).message).toBe(
      'Write a reason so the team understands.',
    );
    const server = new ApiError({ status: 500, code: 'INTERNAL', message: 'boom' });
    expect(taskErrorMessage(server, 'en')).not.toContain('boom');
  });
});
