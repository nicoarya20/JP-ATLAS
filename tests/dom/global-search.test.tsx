/** Top-bar search (DOM): typing offers "search in list" and pages, picking one navigates and clears the box. */
import '../support/dom-env';
import { describe, expect, test } from 'bun:test';
import { FiFolder, FiHome } from 'react-icons/fi';
import { GlobalSearch } from '../../app/components/frame/GlobalSearch';
import { GLOBAL_SEARCH_COPY, type SearchScope } from '../../app/components/frame/global-search';
import type { NavGroup } from '../../app/components/frame/nav';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

const NAV: NavGroup[] = [
  {
    items: [
      { to: '/app', label: 'Beranda', icon: FiHome },
      { to: '/app/projects', label: 'Proyek', icon: FiFolder, description: 'Daftar proyek' },
    ],
  },
];
const SCOPES: SearchScope[] = [{ label: 'Proyek', path: '/app/projects', param: 'q' }];

async function setup() {
  const view = await renderDom(<GlobalSearch nav={NAV} scopes={SCOPES} />, { path: '/app' });
  // The accessible name also labels the listbox, so the placeholder is the one unique handle.
  const box = view.screen.getByPlaceholderText(GLOBAL_SEARCH_COPY.placeholder) as HTMLInputElement;
  return { ...view, box };
}

async function type(box: HTMLInputElement, value: string) {
  fireEvent.focus(box);
  fireEvent.change(box, { target: { value } });
  await settle();
}

describe('GlobalSearch', () => {
  test('typing a term offers to search it in the project list', async () => {
    const { screen, box } = await setup();
    await type(box, 'laporan');
    expect(screen.getByText(GLOBAL_SEARCH_COPY.searchIn('laporan', 'Proyek'))).toBeTruthy();
  });

  test('picking the search option opens the list with the term and empties the box', async () => {
    const { screen, box, router } = await setup();
    await type(box, 'laporan');
    fireEvent.click(screen.getByText(GLOBAL_SEARCH_COPY.searchIn('laporan', 'Proyek')));
    await settle();
    expect(router.state.location.pathname).toBe('/app/projects');
    expect(router.state.location.search).toBe('?q=laporan');
    expect(box.value).toBe('');
  });

  test('a page whose name matches is listed and picking it navigates there', async () => {
    const { screen, box, router } = await setup();
    await type(box, 'proyek');
    fireEvent.click(screen.getByRole('option', { name: 'Proyek' }));
    await settle();
    expect(router.state.location.pathname).toBe('/app/projects');
    expect(router.state.location.search).toBe('');
  });

  test('"/" moves focus into the search box', async () => {
    const { box } = await setup();
    expect(document.activeElement).not.toBe(box);
    fireEvent.keyDown(document.documentElement, { key: '/' });
    await settle();
    expect(document.activeElement).toBe(box);
  });
});
