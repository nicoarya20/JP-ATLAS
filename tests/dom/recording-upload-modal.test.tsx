/** "Unggah rekaman" dialog (DOM): the consent tick never survives a close, so each upload needs a fresh one. */
import '../support/dom-env';
import { describe, expect, test } from 'bun:test';
import { useState } from 'react';
import { RECORDING_COPY } from '../../app/components/events/event-recordings.copy';
import { RecordingUploadModal } from '../../app/components/events/RecordingUploadModal';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

function Harness() {
  const [opened, setOpened] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpened(true)}>
        buka
      </button>
      <RecordingUploadModal
        opened={opened}
        onClose={() => setOpened(false)}
        job={{ kind: 'idle' }}
        onFile={async () => {}}
      />
    </>
  );
}

describe('RecordingUploadModal consent', () => {
  test('is unticked again after closing and reopening', async () => {
    const { screen } = await renderDom(<Harness />);
    const box = () => screen.getByLabelText(RECORDING_COPY.consent) as HTMLInputElement;
    fireEvent.click(box());
    await settle();
    expect(box().checked).toBe(true);
    fireEvent.click(document.querySelector('.mantine-Modal-close') as HTMLElement);
    await settle();
    fireEvent.click(screen.getByText('buka'));
    await settle();
    expect(box().checked).toBe(false);
  });
});
