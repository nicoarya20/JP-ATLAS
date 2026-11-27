/** Shared confirm dialog (DOM): it names the action, "Batal" closes without acting, the verb button acts once. */
import '../support/dom-env';
import { describe, expect, mock, test } from 'bun:test';
import { Button } from '@mantine/core';
import { CANCEL_LABEL, confirmAction } from '../../app/components/ui/confirmAction';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

const COPY = {
  trigger: 'Keluarkan anggota',
  title: 'Keluarkan Budi dari proyek?',
  body: 'Budi tidak lagi melihat tugas proyek ini.',
  confirm: 'Keluarkan',
} as const; // test-only

async function openDialog() {
  const onConfirm = mock(() => {});
  const view = await renderDom(
    <Button
      onClick={() =>
        confirmAction({
          title: COPY.title,
          body: COPY.body,
          confirmLabel: COPY.confirm,
          danger: true,
          onConfirm,
        })
      }
    >
      {COPY.trigger}
    </Button>,
  );
  fireEvent.click(view.screen.getByRole('button', { name: COPY.trigger }));
  await settle();
  return { ...view, onConfirm };
}

describe('confirmAction', () => {
  test('the dialog shows the question, its impact and the two labelled buttons', async () => {
    const { screen } = await openDialog();
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain(COPY.title);
    expect(dialog.textContent).toContain(COPY.body);
    expect(screen.getByRole('button', { name: COPY.confirm })).toBeTruthy();
    expect(screen.getByRole('button', { name: CANCEL_LABEL })).toBeTruthy();
  });

  test('"Batal" closes the dialog and does not run the action', async () => {
    const { screen, onConfirm } = await openDialog();
    fireEvent.click(screen.getByRole('button', { name: CANCEL_LABEL }));
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test('the verb button runs the action once and closes the dialog', async () => {
    const { screen, onConfirm } = await openDialog();
    fireEvent.click(screen.getByRole('button', { name: COPY.confirm }));
    await settle();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
