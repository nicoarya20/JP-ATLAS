/** The task list filters (DOM) in English and in Indonesian: labels, presets and sort options. */
import '../support/dom-env';
import { afterEach, describe, expect, test } from 'bun:test';
import { TaskFilters } from '../../app/components/tasks/TaskFilters';
import { LocaleProvider } from '../../app/i18n';
import { setActiveLocale } from '../../app/i18n/active';
import type { Locale } from '../../app/i18n/types';
import { parseTaskFilters } from '../../app/lib/tasks-filters';
import { useUrlFilters } from '../../app/lib/use-url-filters';
import { renderDom, setupDomFile, within } from '../support/dom-render';

setupDomFile();
afterEach(() => setActiveLocale('id'));

function Tab({ locale }: { locale: Locale }) {
  const { filters, setFilters } = useUrlFilters(parseTaskFilters);
  return (
    <LocaleProvider locale={locale}>
      <TaskFilters filters={filters} onChange={setFilters} projects={[]} people={[]} locked />
    </LocaleProvider>
  );
}

describe('TaskFilters language', () => {
  test('English labels the quick filters, search and filter fields', async () => {
    const { screen } = await renderDom(<Tab locale="en" />, { path: '/app/projects/p-1/tasks' });
    const group = screen.getByRole('radiogroup', { name: 'Quick filters' });
    for (const name of ['All', 'My tasks', 'Overdue']) {
      expect(within(group).getByRole('radio', { name })).toBeTruthy();
    }
    expect(screen.getByLabelText('Search tasks')).toBeTruthy();
    expect(screen.getByText('Priority')).toBeTruthy();
    expect(screen.queryByText('Saringan cepat')).toBeNull();
  });

  test('Indonesian keeps its words', async () => {
    const { screen } = await renderDom(<Tab locale="id" />, { path: '/app/projects/p-1/tasks' });
    const group = screen.getByRole('radiogroup', { name: 'Saringan cepat' });
    for (const name of ['Semua', 'Tugas saya', 'Terlambat']) {
      expect(within(group).getByRole('radio', { name })).toBeTruthy();
    }
    expect(screen.getByLabelText('Cari tugas')).toBeTruthy();
  });
});
