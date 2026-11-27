/**
 * Pengaturan (DOM, G-09): the T3 "Hapus akun" form only arms its button once the email (and the
 * password, when the account has one) is typed, and an Admin's "Pengaturan tim" card opens the
 * Pemberitahuan tab of /dashboard/settings.
 */
import '../support/dom-env';
import { describe, expect, mock, test } from 'bun:test';
import { DELETE_ACCOUNT_COPY, TEAM_SETTINGS_COPY } from '../../app/components/account/account.copy';
import { DeleteForm } from '../../app/components/account/DeleteAccountCard';
import { TeamSettingsCard } from '../../app/components/account/TeamSettingsCard';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

const EMAIL = 'budi@example.test'; // test-only

async function deleteForm(needsPassword: boolean) {
  const onClose = mock(() => {});
  const view = await renderDom(
    <DeleteForm email={EMAIL} needsPassword={needsPassword} onClose={onClose} />,
  );
  const confirm = () =>
    view.screen.getByRole('button', { name: DELETE_ACCOUNT_COPY.confirm }) as HTMLButtonElement;
  const emailInput = view.screen.getByPlaceholderText(EMAIL) as HTMLInputElement;
  return { ...view, confirm, emailInput, onClose };
}

describe('DeleteForm (T3)', () => {
  test('a wrong email keeps the button off; the right one, in any case, arms it', async () => {
    const { confirm, emailInput } = await deleteForm(false);
    expect(confirm().disabled).toBe(true);
    fireEvent.change(emailInput, { target: { value: 'budi@example' } });
    await settle();
    expect(confirm().disabled).toBe(true);
    fireEvent.change(emailInput, { target: { value: 'BUDI@example.test' } });
    await settle();
    expect(confirm().disabled).toBe(false);
  });

  test('an account with a password also needs the password typed', async () => {
    const { confirm, emailInput, screen } = await deleteForm(true);
    fireEvent.change(emailInput, { target: { value: EMAIL } });
    await settle();
    expect(confirm().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(DELETE_ACCOUNT_COPY.password), {
      target: { value: 'rahasia' }, // test-only
    });
    await settle();
    expect(confirm().disabled).toBe(false);
  });

  test('Batal closes the dialog without deleting anything', async () => {
    const { screen, onClose } = await deleteForm(false);
    fireEvent.click(screen.getByRole('button', { name: DELETE_ACCOUNT_COPY.cancel }));
    await settle();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('TeamSettingsCard', () => {
  test('the link opens the Pemberitahuan tab of the Admin settings', async () => {
    const { screen, router } = await renderDom(<TeamSettingsCard />, { path: '/app/settings' });
    fireEvent.click(screen.getByRole('link', { name: TEAM_SETTINGS_COPY.link }));
    await settle();
    expect(router.state.location.pathname).toBe('/dashboard/settings');
    expect(router.state.location.search).toBe('?tab=pemberitahuan');
  });
});
