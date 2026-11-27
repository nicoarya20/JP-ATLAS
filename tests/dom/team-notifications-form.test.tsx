/** Pengaturan › Pemberitahuan form (DOM, M09): switches and reminder boxes edit a draft, Save sends it once. */
import '../support/dom-env';
import { describe, expect, mock, test } from 'bun:test';
import { TEAM_NOTIFICATIONS_COPY as COPY } from '../../app/components/admin/settings/pemberitahuan.copy';
import {
  type TeamNotifications,
  TeamNotificationsForm,
  type TeamNotificationsInput,
} from '../../app/components/admin/settings/pemberitahuan.form';
import { TEAM_REMINDER_CHOICES_MIN } from '../../server/settings-notification-defaults.choices';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

const BUILT_IN: TeamNotifications = {
  news: true,
  eventReminder: true,
  eventReminderMinutes: [1440, 30],
  choices: [...TEAM_REMINDER_CHOICES_MIN],
};

async function setup(initial: TeamNotifications = BUILT_IN, saving = false) {
  const onSave = mock((_next: TeamNotificationsInput) => {});
  const view = await renderDom(
    <TeamNotificationsForm initial={initial} saving={saving} onSave={onSave} />,
  );
  const box = (label: string) =>
    view.screen.getByRole('checkbox', { name: label }) as HTMLInputElement;
  const saveButton = () =>
    view.screen.getByRole('button', { name: COPY.save }) as HTMLButtonElement;
  return { ...view, onSave, box, saveButton };
}

describe('TeamNotificationsForm', () => {
  test('shows the stored defaults; nothing changed means nothing to save', async () => {
    const { box, saveButton, screen } = await setup();
    expect((screen.getByRole('switch', { name: COPY.news }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(box('1 hari sebelum').checked).toBe(true);
    expect(box('30 menit sebelum').checked).toBe(true);
    expect(box('2 jam sebelum').checked).toBe(false);
    expect(saveButton().disabled).toBe(true);
  });

  test('switching news off and ticking two hours sends the whole draft, longest first', async () => {
    const { box, saveButton, screen, onSave } = await setup();
    fireEvent.click(screen.getByRole('switch', { name: COPY.news }));
    fireEvent.click(box('2 jam sebelum'));
    fireEvent.click(box('30 menit sebelum'));
    await settle();
    expect(saveButton().disabled).toBe(false);
    fireEvent.click(saveButton());
    await settle();
    expect(onSave.mock.calls).toEqual([
      [{ news: false, eventReminder: true, eventReminderMinutes: [1440, 120] }],
    ]);
  });

  test('at the per-event cap the unticked boxes are disabled', async () => {
    const { box } = await setup({ ...BUILT_IN, eventReminderMinutes: [2880, 1440, 120, 60, 30] });
    expect(box('15 menit sebelum').disabled).toBe(true);
    expect(box('2 hari sebelum').disabled).toBe(false);
  });

  test('while saving the button shows its loader and cannot be pressed again', async () => {
    const { saveButton } = await setup({ ...BUILT_IN, news: false }, true);
    expect(saveButton().getAttribute('data-loading')).toBe('true');
    expect(saveButton().disabled).toBe(true);
  });
});
