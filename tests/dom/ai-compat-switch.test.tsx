/** "Mode kompatibel" switch of an AI slot (DOM): label and description in both languages, and it reports the toggle. */
import '../support/dom-env';
import { describe, expect, test } from 'bun:test';
import { AiCompatSwitch } from '../../app/components/ai-providers/AiCompatSwitch';
import { LocaleProvider } from '../../app/i18n';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

const box = () => document.querySelector('input[type="checkbox"]') as HTMLInputElement;

describe('AiCompatSwitch', () => {
  test('shows the Indonesian label and the prompt-injection warning', async () => {
    const { screen } = await renderDom(
      <LocaleProvider locale="id">
        <AiCompatSwitch checked={false} onChange={() => {}} />
      </LocaleProvider>,
    );
    expect(screen.getByText('Mode kompatibel (kirim instruksi di pesan pengguna)')).toBeTruthy();
    expect(screen.getByText(/membuang system prompt/)).toBeTruthy();
    expect(screen.getByText(/prompt injection/)).toBeTruthy();
    expect(box().checked).toBe(false);
  });

  test('speaks English when the page does', async () => {
    const { screen } = await renderDom(
      <LocaleProvider locale="en">
        <AiCompatSwitch checked onChange={() => {}} />
      </LocaleProvider>,
    );
    expect(screen.getByText(/Compatibility mode/)).toBeTruthy();
    expect(box().checked).toBe(true);
  });

  test('reports the new value when toggled, and is inert when disabled', async () => {
    const seen: boolean[] = [];
    await renderDom(
      <LocaleProvider locale="id">
        <AiCompatSwitch checked={false} onChange={(v) => seen.push(v)} />
      </LocaleProvider>,
    );
    fireEvent.click(box());
    await settle();
    expect(seen).toEqual([true]);

    document.body.innerHTML = '';
    await renderDom(
      <LocaleProvider locale="id">
        <AiCompatSwitch checked={false} disabled onChange={(v) => seen.push(v)} />
      </LocaleProvider>,
    );
    expect(box().disabled).toBe(true);
  });
});
