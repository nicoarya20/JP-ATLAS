/** "Uji rekaman" of the speaker-separation slot (DOM): disabled without a slot, lists speakers in both languages. */
import '../support/dom-env';
import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { AiSpeakerSamplePanel } from '../../app/components/ai-providers/AiSpeakerSamplePanel';
import { LocaleProvider } from '../../app/i18n';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

const outcome = {
  ok: true,
  latencyMs: 900,
  speakerCount: 2,
  durationSeconds: 125,
  language: 'id',
  utterances: [
    { speaker: 1, startMs: 0, endMs: 3000, text: 'Halo pendengar.' },
    { speaker: 2, startMs: 65_000, endMs: 70_000, text: 'Terima kasih sudah mengundang.' },
  ],
};

let fetchSpy: { mockRestore(): void } | null = null;
afterEach(() => fetchSpy?.mockRestore());

async function runWith(locale: 'id' | 'en', run: string) {
  const calls: string[] = [];
  fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async (url: string) => {
    calls.push(String(url));
    return Response.json(outcome);
  }) as unknown as typeof fetch);
  const { screen } = await renderDom(
    <LocaleProvider locale={locale}>
      <AiSpeakerSamplePanel ready />
    </LocaleProvider>,
  );
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  const file = new File([new Uint8Array([0x49, 0x44, 0x33])], 'podcast.mp3', {
    type: 'audio/mpeg',
  });
  fireEvent.change(input, { target: { files: [file] } });
  await settle();
  fireEvent.click(screen.getByRole('button', { name: run }));
  await settle();
  await settle();
  return { screen, calls };
}

describe('AiSpeakerSamplePanel', () => {
  test('without a usable slot the button is disabled and says what to do', async () => {
    const { screen } = await renderDom(<AiSpeakerSamplePanel ready={false} />);
    expect(screen.getByText(/Simpan slot dengan key yang aktif dulu/)).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Pisahkan pembicara' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  test('uploads the file and lists "Pembicara N — m:ss — text"', async () => {
    const { screen, calls } = await runWith('id', 'Pisahkan pembicara');
    expect(calls).toEqual(['/api/ai-providers/meeting_speakers/sample']);
    expect(screen.getByText('2 pembicara · durasi 2:05')).toBeTruthy();
    const items = [...document.querySelectorAll('li')].map((li) => li.textContent);
    expect(items).toEqual([
      'Pembicara 1 — 0:00 — Halo pendengar.',
      'Pembicara 2 — 1:05 — Terima kasih sudah mengundang.',
    ]);
  });

  test('speaks English when the page does', async () => {
    const { screen } = await runWith('en', 'Separate speakers');
    expect(screen.getByText('2 speakers · length 2:05')).toBeTruthy();
    expect(document.querySelector('li')?.textContent).toBe('Speaker 1 — 0:00 — Halo pendengar.');
  });
});
