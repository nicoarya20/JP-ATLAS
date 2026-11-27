/** "+ Tambah" menu (DOM): opens on click, offers "Proyek baru" only when allowed, and an entry navigates. */
import '../support/dom-env';
import { describe, expect, test } from 'bun:test';
import { QUICK_CREATE_COPY, QuickCreateMenu } from '../../app/components/frame/QuickCreateMenu';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

async function openMenu(canCreateProject: boolean) {
  const view = await renderDom(<QuickCreateMenu canCreateProject={canCreateProject} />, {
    path: '/app',
  });
  fireEvent.click(view.screen.getByRole('button', { name: QUICK_CREATE_COPY.button }));
  await settle();
  return view;
}

describe('QuickCreateMenu', () => {
  test('the menu is closed until the button is clicked', async () => {
    const { screen } = await renderDom(<QuickCreateMenu canCreateProject />);
    expect(screen.queryByRole('menuitem', { name: QUICK_CREATE_COPY.task })).toBeNull();
  });

  test('a user who may create projects sees all three entries', async () => {
    const { screen } = await openMenu(true);
    const items = screen.getAllByRole('menuitem').map((el) => el.textContent);
    expect(items).toEqual([
      QUICK_CREATE_COPY.task,
      QUICK_CREATE_COPY.event,
      QUICK_CREATE_COPY.project,
    ]);
  });

  test('without the create-project right the project entry is absent', async () => {
    const { screen } = await openMenu(false);
    expect(screen.queryByRole('menuitem', { name: QUICK_CREATE_COPY.project })).toBeNull();
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
  });

  test('choosing "Tugas baru" opens the new-task page', async () => {
    const { screen, router } = await openMenu(true);
    fireEvent.click(screen.getByRole('menuitem', { name: QUICK_CREATE_COPY.task }));
    await settle();
    expect(router.state.location.pathname).toBe('/app/tasks/new');
  });
});
