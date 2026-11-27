/**
 * Quick filters of the project Tugas tab (DOM, audit P-02): clicking Semua / Tugas saya / Terlambat
 * writes the existing URL filters, and the lit segment follows the URL.
 */
import '../support/dom-env';
import { describe, expect, test } from 'bun:test';
import { TaskFilters } from '../../app/components/tasks/TaskFilters';
import { FILTER_COPY } from '../../app/components/tasks/tasks.copy';
import { parseTaskFilters } from '../../app/lib/tasks-filters';
import { useUrlFilters } from '../../app/lib/use-url-filters';
import { fireEvent, renderDom, settle, setupDomFile, within } from '../support/dom-render';

setupDomFile();

function Tab({ locked = true }: { locked?: boolean }) {
  const { filters, setFilters } = useUrlFilters(parseTaskFilters);
  return (
    <TaskFilters
      filters={filters}
      onChange={setFilters}
      projects={[]}
      people={[]}
      locked={locked}
    />
  );
}

const PATH = '/app/projects/p-1/tasks'; // test-only

describe('project tab quick filters', () => {
  test('Tugas saya and Terlambat write orang / tenggat, Semua clears them', async () => {
    const { screen, router } = await renderDom(<Tab />, { path: `${PATH}?q=keramik` });
    const group = screen.getByRole('radiogroup', { name: FILTER_COPY.presetLabel });
    const radio = (name: string) => within(group).getByRole('radio', { name });
    expect((radio(FILTER_COPY.presetAll) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(radio(FILTER_COPY.presetMine));
    await settle();
    expect(router.state.location.search).toBe('?q=keramik&orang=saya');
    expect((radio(FILTER_COPY.presetMine) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(radio(FILTER_COPY.presetOverdue));
    await settle();
    expect(new URLSearchParams(router.state.location.search).get('tenggat')).toBe('terlambat');
    expect(new URLSearchParams(router.state.location.search).get('orang')).toBeNull();

    fireEvent.click(radio(FILTER_COPY.presetAll));
    await settle();
    expect(router.state.location.search).toBe('?q=keramik');
  });

  test('a link with another person picked lights no preset', async () => {
    const { screen } = await renderDom(<Tab />, { path: `${PATH}?orang=u-9` });
    const group = screen.getByRole('radiogroup', { name: FILTER_COPY.presetLabel });
    const checked = within(group)
      .getAllByRole('radio')
      .filter((r) => (r as HTMLInputElement).checked);
    expect(checked).toEqual([]);
  });

  test('the Tugas page keeps its scope toggle and gets no quick filters', async () => {
    const { screen } = await renderDom(<Tab locked={false} />, { path: '/app/tasks' });
    expect(screen.queryByRole('radiogroup', { name: FILTER_COPY.presetLabel })).toBeNull();
    expect(screen.getByRole('radiogroup', { name: FILTER_COPY.scopeLabel })).toBeTruthy();
  });
});
