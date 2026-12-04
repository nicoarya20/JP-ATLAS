/**
 * Mini-player of the live recording (DOM) over a fake controller: name, clock and unsent count,
 * Pause/Resume, a confirmed Stop, skip behind its confirm after a halt, hidden while the dialog is open.
 */
import '../support/dom-env';
import { describe, expect, mock, test } from 'bun:test';
import type { ReactNode } from 'react';
import { formatClock, RecordingDock } from '../../app/components/recording/RecordingDock';
import {
  type RecordAnywhere,
  RecordAnywhereContext,
} from '../../app/components/recording/record-anywhere.context';
import { eventRecordingLiveId as L } from '../../app/i18n/eventRecordingLive.id';
import { fireEvent, renderDom, setupDomFile, within } from '../support/dom-render';

setupDomFile();

type Over = Partial<RecordAnywhere['snapshot']> & {
  dialogOpen?: boolean;
  active?: boolean;
  elapsedMs?: number;
};

function fake(over: Over = {}) {
  const controller = {
    pause: mock(() => undefined),
    resume: mock(() => undefined),
    stop: mock(() => undefined),
    sendRest: mock(() => undefined),
    retryUpload: mock(() => undefined),
    skipRefused: mock(async () => undefined),
  };
  const expand = mock(() => undefined);
  const { dialogOpen = false, active = true, elapsedMs = 65_000, ...snap } = over;
  const value = {
    controller,
    snapshot: {
      target: { eventId: 'e 1', title: 'Weekly sync' }, // test-only
      phase: { kind: 'recording' },
      unsent: 2,
      maxReached: false,
      discarding: false,
      haltedLive: false,
      ...snap,
    },
    elapsedMs,
    active,
    dialogOpen,
    expand,
  } as unknown as RecordAnywhere;
  return { controller, expand, value };
}

const wrap = (value: RecordAnywhere): ReactNode => (
  <RecordAnywhereContext.Provider value={value}>
    <RecordingDock />
  </RecordAnywhereContext.Provider>
);

// Both layouts are in the DOM (CSS hides one); the first match is the desktop pill.
const first = (els: HTMLElement[]) => els[0] as HTMLElement;

describe('formatClock', () => {
  test('m:ss, then h:mm:ss from the first hour', () => {
    expect(formatClock(65_000)).toBe('1:05');
    expect(formatClock(3_725_000)).toBe('1:02:05');
    expect(formatClock(-5)).toBe('0:00');
  });
});

describe('RecordingDock', () => {
  test('shows the event name, the clock and the unsent count', async () => {
    const { value } = fake();
    const { screen } = await renderDom(wrap(value));
    expect(screen.getAllByText('Weekly sync').length).toBeGreaterThan(0);
    expect(screen.getAllByText('1:05').length).toBeGreaterThan(0);
    expect(screen.getByText(L.recording.unsent(2))).toBeTruthy();
    expect(screen.getByText(L.recording.live)).toBeTruthy();
  });

  test('links to the notes page of the event', async () => {
    const { value } = fake();
    const { screen } = await renderDom(wrap(value));
    const link = screen.getByText(L.dock.openNotes).closest('a');
    expect(link?.getAttribute('href')).toBe('/app/events/e%201/notes?langkah=teks');
  });

  test('Pause pauses; when paused it says Paused and Resume resumes', async () => {
    const live = fake();
    const a = await renderDom(wrap(live.value));
    fireEvent.click(first(a.screen.getAllByLabelText(L.recording.pause)));
    expect(live.controller.pause).toHaveBeenCalledTimes(1);
    a.unmount();

    const paused = fake({ phase: { kind: 'paused' } });
    const b = await renderDom(wrap(paused.value));
    expect(b.screen.getByText(L.recording.paused)).toBeTruthy();
    fireEvent.click(first(b.screen.getAllByLabelText(L.recording.resume)));
    expect(paused.controller.resume).toHaveBeenCalledTimes(1);
  });

  test('Stop asks first and stops only after the confirm', async () => {
    const { value, controller } = fake();
    const { screen } = await renderDom(wrap(value));
    fireEvent.click(first(screen.getAllByLabelText(L.recording.stop)));
    expect(controller.stop).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: L.stopConfirm.confirm }),
    );
    expect(controller.stop).toHaveBeenCalledTimes(1);
  });

  test('after a halt: warning, skip behind its confirm, retry sends again', async () => {
    const { value, controller } = fake({ haltedLive: true });
    const { screen } = await renderDom(wrap(value));
    expect(screen.getAllByText(L.dock.halted).length).toBeGreaterThan(0);
    fireEvent.click(first(screen.getAllByLabelText(L.dock.skip)));
    expect(controller.skipRefused).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: L.skipRefused.confirm }));
    expect(controller.skipRefused).toHaveBeenCalledTimes(1);
    // Still recording: Retry (desktop button and phone icon) only re-tries the queue, never finishes.
    const phoneRetry = screen.getAllByLabelText(L.sending.retry);
    expect(phoneRetry.length).toBeGreaterThan(0);
    fireEvent.click(first(phoneRetry));
    fireEvent.click(
      screen
        .getAllByText(L.sending.retry)
        .find((e) => e.closest('button') && !e.closest('[aria-label]')) ?? first(phoneRetry),
    );
    expect(controller.retryUpload).toHaveBeenCalledTimes(2);
    expect(controller.sendRest).not.toHaveBeenCalled();
  });

  test('after the recording ended and sending halted, Retry sends the rest', async () => {
    const { value, controller } = fake({ phase: { kind: 'halted', message: 'x' } });
    const { screen } = await renderDom(wrap(value));
    fireEvent.click(first(screen.getAllByRole('button', { name: L.sending.retry })));
    expect(controller.sendRest).toHaveBeenCalledTimes(1);
    expect(controller.retryUpload).not.toHaveBeenCalled();
  });

  test('sending shows the sending line and no Pause/Stop', async () => {
    const { value } = fake({ phase: { kind: 'sending' } });
    const { screen } = await renderDom(wrap(value));
    expect(screen.getAllByText(L.dock.sending).length).toBeGreaterThan(0);
    expect(screen.queryAllByLabelText(L.recording.stop)).toHaveLength(0);
  });

  test('Expand opens the dialog', async () => {
    const { value, expand } = fake();
    const { screen } = await renderDom(wrap(value));
    fireEvent.click(first(screen.getAllByLabelText(L.dock.expand)));
    expect(expand).toHaveBeenCalledTimes(1);
  });

  test('renders nothing while the dialog is open or no session is active', async () => {
    for (const over of [{ dialogOpen: true }, { active: false }, { target: null }] as Over[]) {
      const { value } = fake(over);
      const { screen, unmount } = await renderDom(wrap(value));
      expect(screen.queryAllByRole('region')).toHaveLength(0);
      unmount();
    }
  });
});
