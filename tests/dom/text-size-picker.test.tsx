/** Settings text-size picker (DOM): the active size says so in words, a click picks another, saving locks the rest. */
import '../support/dom-env';
import { describe, expect, mock, test } from 'bun:test';
import { APPEARANCE_COPY, TEXT_SIZE_LABELS } from '../../app/components/account/account.copy';
import { TextSizePicker } from '../../app/components/account/TextSizePicker';
import type { TextSize } from '../../server/pm/enums';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

async function setup(value: TextSize, pending: TextSize | null = null) {
  const onPick = mock((_size: TextSize) => {});
  const view = await renderDom(<TextSizePicker value={value} pending={pending} onPick={onPick} />);
  const button = (size: TextSize) =>
    view.screen.getByRole('button', { name: new RegExp(`Aa ${TEXT_SIZE_LABELS[size]}\\b`) });
  return { ...view, onPick, button };
}

describe('TextSizePicker', () => {
  test('the current size is pressed and labelled in words, the others invite a choice', async () => {
    const { button } = await setup('besar');
    expect(button('besar').getAttribute('aria-pressed')).toBe('true');
    expect(button('besar').textContent).toContain(APPEARANCE_COPY.active);
    expect(button('normal').getAttribute('aria-pressed')).toBe('false');
    expect(button('normal').textContent).toContain(APPEARANCE_COPY.choose);
  });

  test('clicking another size picks it; clicking the current one does nothing', async () => {
    const { button, onPick } = await setup('normal');
    fireEvent.click(button('sangat_besar'));
    fireEvent.click(button('normal'));
    await settle();
    expect(onPick.mock.calls).toEqual([['sangat_besar']]);
  });

  test('while one size saves, the other buttons are disabled and cannot be picked', async () => {
    const { button, onPick } = await setup('normal', 'besar');
    expect(button('besar').getAttribute('data-loading')).toBe('true');
    expect((button('sangat_besar') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button('sangat_besar'));
    await settle();
    expect(onPick).not.toHaveBeenCalled();
  });
});
