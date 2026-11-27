/** "Hapus user permanen" (DOM, T3): the red button stays off until the person's email is typed back. */
import '../support/dom-env';
import { describe, expect, mock, test } from 'bun:test';
import {
  DELETE_USER_COPY as COPY,
  DeleteUserForm,
  emailMatches,
} from '../../app/components/users/DeleteUserForm';
import type { AdminUser } from '../../app/lib/admin-users-api';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

const USER = { id: 'u1', name: 'Rina', email: 'rina@example.test' } as AdminUser; // test-only

async function setup() {
  const onConfirm = mock(() => {});
  const onCancel = mock(() => {});
  const view = await renderDom(
    <DeleteUserForm user={USER} onConfirm={onConfirm} onCancel={onCancel} />,
  );
  const input = view.screen.getByRole('textbox', { name: COPY.typeEmail }) as HTMLInputElement;
  const confirm = view.screen.getByRole('button', { name: COPY.confirm }) as HTMLButtonElement;
  return { ...view, input, confirm, onConfirm, onCancel };
}

describe('DeleteUserForm', () => {
  test('stays disabled for a wrong email and wakes up for the right one, whatever its case', async () => {
    const { input, confirm, onConfirm } = await setup();
    expect(confirm.disabled).toBe(true);
    fireEvent.change(input, { target: { value: 'rina@example' } });
    await settle();
    expect(confirm.disabled).toBe(true);
    fireEvent.change(input, { target: { value: ' Rina@Example.test ' } });
    await settle();
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    await settle();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test('Batal closes without deleting', async () => {
    const { screen, onConfirm, onCancel } = await setup();
    fireEvent.click(screen.getByRole('button', { name: COPY.cancel }));
    await settle();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test('emailMatches ignores case and outer spaces only', () => {
    expect(emailMatches(' A@B.test ', 'a@b.test')).toBe(true);
    expect(emailMatches('a@b.tes', 'a@b.test')).toBe(false);
  });
});
