/**
 * "Rekam rapat" dialog (DOM) with a fake microphone, MediaRecorder, AudioContext, wake lock and API:
 * consent → recording → confirmed stop → finish; CHUNKS_MISSING resend + retry once, then the gaps
 * confirm with acceptGaps; denied microphone; confirmed discard deletes; a session of another tab.
 */
import '../support/dom-env';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { RecordingToTextButton } from '../../app/components/events/RecordingToTextButton';
import { RecordAnywhereProvider } from '../../app/components/recording/RecordAnywhereProvider';
import { useRecordAnywhere } from '../../app/components/recording/record-anywhere.context';
import { NAMESPACES } from '../../app/i18n';
import { eventRecordingLiveId as L } from '../../app/i18n/eventRecordingLive.id';
import { fireEvent, renderDom, settle, setupDomFile, within } from '../support/dom-render';

setupDomFile();

type Call = { url: string; method: string; body: unknown };
type Reply = (call: Call) => Response | undefined;

const SOURCE = { id: 's1', status: 'recording', origin: 'live' }; // test-only
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const missing = (pieces: number[], parts: number[]) =>
  json(409, { error: 'x', code: 'CHUNKS_MISSING', status: 409, missing: { pieces, parts } });

let calls: Call[];
let replies: Reply[];
let micDenied: boolean;
let wakeLock: boolean;
const realFetch = globalThis.fetch;
const g = globalThis as Record<string, unknown>;

class FakeRecorder {
  static isTypeSupported = () => true;
  state: 'inactive' | 'recording' = 'inactive';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() {
    this.state = 'recording';
  }
  requestData() {}
  pause() {
    this.state = 'inactive';
  }
  resume() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    setTimeout(() => {
      this.ondataavailable?.({ data: new Blob(['audio'], { type: 'audio/webm' }) });
      this.onstop?.();
    }, 0);
  }
}

class FakeAudioContext {
  createAnalyser = () => ({ fftSize: 0, getFloatTimeDomainData: () => undefined });
  createMediaStreamSource = () => ({ connect: () => undefined });
  close = () => Promise.resolve();
}

function route(call: Call): Response {
  for (const r of replies) {
    const res = r(call);
    if (res) return res;
  }
  if (call.url.endsWith('/live') && call.method === 'POST') return json(201, { source: SOURCE });
  if (call.url.includes('/pieces/')) return json(202, { seq: 0 });
  if (call.url.includes('/parts/')) return new Response(null, { status: 204 });
  if (call.url.endsWith('/finish')) return json(202, { source: { ...SOURCE, status: 'pending' } });
  if (call.method === 'DELETE') return new Response(null, { status: 204 });
  return json(404, { error: 'x', code: 'NOT_FOUND' });
}

beforeEach(() => {
  calls = [];
  replies = [];
  micDenied = false;
  wakeLock = true;
  localStorage.clear();
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    const call = { url, method: init.method ?? 'GET', body };
    calls.push(call);
    return route(call);
  }) as unknown as typeof fetch;
  g.MediaRecorder = FakeRecorder;
  g.AudioContext = FakeAudioContext;
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: async () => {
        if (micDenied) throw new Error('NotAllowedError');
        return { getTracks: () => [{ stop: () => undefined }] };
      },
    },
  });
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: wakeLock ? { request: async () => ({ release: () => Promise.resolve() }) } : undefined,
  });
});

afterEach(() => {
  globalThis.fetch = realFetch;
  g.MediaRecorder = undefined;
  g.AudioContext = undefined;
});

const TITLE = 'Rapat A'; // test-only

function Opener({ eventId }: { eventId: string }) {
  const rec = useRecordAnywhere();
  return (
    <button type="button" onClick={() => rec.open({ eventId, title: TITLE })}>
      open-dialog
    </button>
  );
}

/** Event ids whose finished recording still owes its text to the notes page. */
const pendingIds = () =>
  Object.keys(JSON.parse(localStorage.getItem('live-recording-pending') ?? '{}'));

async function open(eventId: string, extra?: React.ReactNode) {
  const view = await renderDom(
    <RecordAnywhereProvider>
      <Opener eventId={eventId} />
      {extra}
    </RecordAnywhereProvider>,
  );
  fireEvent.click(view.screen.getByText('open-dialog'));
  await settle();
  return view;
}

/** Ticks consent and starts; the fake recorder runs from here. */
async function startRecording(screen: Awaited<ReturnType<typeof open>>['screen']) {
  fireEvent.click(screen.getByLabelText(L.consent.tick));
  await settle();
  fireEvent.click(screen.getByRole('button', { name: L.consent.start }));
  await settle();
  await settle();
}

/** The confirm dialog opened on top of the recording dialog (the one not titled "Rekam rapat"). */
const topDialog = (screen: Awaited<ReturnType<typeof open>>['screen']) => {
  const confirm = screen.getAllByRole('dialog').find((d) => !d.textContent?.includes(L.title));
  if (!confirm) throw new Error('No confirm dialog is open');
  return within(confirm);
};

async function confirmTop(screen: Awaited<ReturnType<typeof open>>['screen'], label: string) {
  fireEvent.click(topDialog(screen).getByRole('button', { name: label }));
  for (let i = 0; i < 6; i++) await settle();
}

const finishCalls = () => calls.filter((c) => c.url.endsWith('/finish'));

describe('LiveRecordingModal', () => {
  test('consent gates the start; recording shows the clock and the stop needs a confirm', async () => {
    const { screen } = await open('e-a');
    const startBtn = screen.getByRole('button', { name: L.consent.start }) as HTMLButtonElement;
    expect(startBtn.disabled).toBe(true);
    await startRecording(screen);
    expect(calls[0]).toMatchObject({ method: 'POST', body: { consent: true } });
    expect(screen.getByText(L.recording.live)).toBeTruthy();
    expect(screen.getByRole('timer').textContent).toBe('00:00');

    fireEvent.click(screen.getByRole('button', { name: L.recording.stop }));
    await settle();
    expect(topDialog(screen).getByText(L.stopConfirm.body)).toBeTruthy();
    await confirmTop(screen, L.stopConfirm.confirm);

    expect(finishCalls()).toHaveLength(1);
    expect(finishCalls()[0].body).toMatchObject({ pieces: 1, parts: 1 });
    expect(calls.some((c) => c.url.includes('/live/pieces/0'))).toBe(true);
    expect(calls.some((c) => c.url.includes('/live/parts/0'))).toBe(true);
    expect(screen.getByText(L.processing.title)).toBeTruthy();
    expect(pendingIds()).toHaveLength(1);
    expect(localStorage.getItem('live-recording:e-a')).toBeNull();
  });

  test('CHUNKS_MISSING resends and retries once, then finishing with gaps needs a confirm', async () => {
    replies.push((c) =>
      c.url.endsWith('/finish') && !(c.body as { acceptGaps?: boolean }).acceptGaps
        ? missing([3], [7])
        : undefined,
    );
    const { screen } = await open('e-b');
    await startRecording(screen);
    fireEvent.click(screen.getByRole('button', { name: L.recording.stop }));
    await settle();
    await confirmTop(screen, L.stopConfirm.confirm);

    expect(finishCalls()).toHaveLength(2);
    expect(screen.getByText(L.gaps.title)).toBeTruthy();
    expect(screen.getByText(L.gaps.body(1, 1))).toBeTruthy();
    expect(pendingIds()).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: L.gaps.finish }));
    await settle();
    await confirmTop(screen, L.gaps.confirm);
    expect(finishCalls()).toHaveLength(3);
    expect(finishCalls()[2].body).toMatchObject({ acceptGaps: true });
    expect(pendingIds()).toHaveLength(1);
  });

  test('a denied microphone says how to allow it and opens no session', async () => {
    micDenied = true;
    const { screen } = await open('e-c');
    await startRecording(screen);
    expect(screen.getByText(L.permission.denied)).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  test('"Batalkan" asks first, then deletes the session', async () => {
    const { screen } = await open('e-d');
    await startRecording(screen);
    fireEvent.click(screen.getByRole('button', { name: L.recording.cancel }));
    await settle();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await confirmTop(screen, L.cancelConfirm.confirm);
    const del = calls.find((c) => c.method === 'DELETE');
    expect(del?.url).toBe('/api/app/events/e-d/note/recordings/s1');
    expect(finishCalls()).toHaveLength(0);
    expect(screen.getByRole('button', { name: L.consent.start })).toBeTruthy();
  });

  test('warns for good when the screen cannot be kept on', async () => {
    wakeLock = false;
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined });
    const { screen } = await open('e-e');
    await startRecording(screen);
    expect(screen.getByText(L.wakeLock.unsupported)).toBeTruthy();
  });

  test('an open session of another tab (200) is not continued; it can only be discarded', async () => {
    replies.push((c) => (c.url.endsWith('/live') ? json(200, { source: SOURCE }) : undefined));
    const { screen } = await open('e-f');
    await startRecording(screen);
    expect(screen.getByText(L.orphan)).toBeTruthy();
    expect(screen.queryByRole('timer')).toBeNull();
  });

  test("another tab's session can be finished here with what was sent, after a confirm", async () => {
    const other = {
      ...SOURCE,
      createdAt: '2026-12-02T08:00:00.000Z',
      live: { lastChunkAt: '2026-12-02T08:10:00.000Z' },
    };
    replies.push((c) => (c.url.endsWith('/live') ? json(200, { source: other }) : undefined));
    const { screen } = await open('e-h');
    await startRecording(screen);
    expect(screen.getByRole('button', { name: L.resume.discard })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: L.orphanFinish.button }));
    await settle();
    expect(finishCalls()).toHaveLength(0);
    await confirmTop(screen, L.orphanFinish.confirm);
    expect(finishCalls()[0]).toMatchObject({
      url: '/api/app/events/e-h/note/recordings/s1/live/finish',
      body: { pieces: 0, parts: 0, durationSeconds: 600, acceptGaps: true },
    });
    expect(pendingIds()).toHaveLength(1);
  });

  test('a refused chunk stops sending; finishing without it needs a confirm and drops it', async () => {
    replies.push((c) =>
      c.url.includes('/parts/') ? json(413, { error: 'x', code: 'FILE_TOO_LARGE' }) : undefined,
    );
    const { screen } = await open('e-i');
    await startRecording(screen);
    fireEvent.click(screen.getByRole('button', { name: L.recording.stop }));
    await settle();
    await confirmTop(screen, L.stopConfirm.confirm);
    expect(screen.getByText(new RegExp(L.sending.halted))).toBeTruthy();
    expect(finishCalls()).toHaveLength(0);
    expect(screen.getByRole('button', { name: L.resume.discard })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: L.skipRefused.button }));
    await settle();
    await confirmTop(screen, L.skipRefused.confirm);
    expect(finishCalls()).toHaveLength(1);
    expect(finishCalls()[0].body).toMatchObject({ acceptGaps: true });
    expect(pendingIds()).toHaveLength(1);
  });

  test('reopening offers to send the leftovers of a remembered session', async () => {
    const meta = { sourceId: 's9', pieces: 2, parts: 4, durationMs: 90_000 };
    localStorage.setItem('live-recording:e-g', JSON.stringify(meta));
    const { screen } = await open('e-g');
    await settle();
    expect(screen.getByText(L.resume.title)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: L.resume.send }));
    for (let i = 0; i < 4; i++) await settle();
    expect(finishCalls()[0]).toMatchObject({
      url: '/api/app/events/e-g/note/recordings/s9/live/finish',
      body: { pieces: 2, parts: 4, durationSeconds: 90 },
    });
    expect(pendingIds()).toHaveLength(1);
  });
  test('closing the dialog while recording only minimizes it; the session keeps going', async () => {
    const { screen } = await open('e-j');
    await startRecording(screen);
    const close = document.querySelector('.mantine-Modal-close') as HTMLElement;
    fireEvent.click(close);
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(finishCalls()).toHaveLength(0);
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    expect(localStorage.getItem('live-recording:e-j')).not.toBeNull();
  });

  test('pause and resume switch the badge and the button', async () => {
    const { screen } = await open('e-k');
    await startRecording(screen);
    fireEvent.click(screen.getByRole('button', { name: L.recording.pause }));
    await settle();
    expect(screen.getByText(L.recording.paused)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: L.recording.resume }));
    await settle();
    expect(screen.getByText(L.recording.live)).toBeTruthy();
    expect(screen.getByRole('button', { name: L.recording.pause })).toBeTruthy();
  });

  test("another event's button is disabled with the busy message; its own shows the recording", async () => {
    const other = (
      <RecordingToTextButton
        eventId="e-m"
        eventTitle="Rapat B"
        timeZone="UTC"
        disabledReason={null}
        onText={() => true}
      />
    );
    const { screen } = await open('e-l', other);
    await startRecording(screen);
    fireEvent.click(document.querySelector('.mantine-Modal-close') as HTMLElement);
    await settle();
    const busy = screen.getByRole('button', { name: L.busyElsewhere(TITLE) }) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
  });

  test('a pending insert makes the notes page follow that recording and the entry stays until finished', async () => {
    localStorage.setItem(
      'live-recording-pending',
      JSON.stringify({ 'e-p': { sourceId: 's7', at: Date.now() } }),
    );
    const { screen } = await renderDom(
      <RecordAnywhereProvider>
        <RecordingToTextButton
          eventId="e-p"
          eventTitle="Rapat P"
          timeZone="UTC"
          disabledReason={null}
          onText={() => true}
        />
      </RecordAnywhereProvider>,
    );
    await settle();
    expect(screen.getByText(NAMESPACES.eventOutcomes.id.recordings.processing)).toBeTruthy();
    expect(pendingIds()).toEqual(['e-p']);
  });

  test('a pending insert older than 24 hours is ignored', async () => {
    localStorage.setItem(
      'live-recording-pending',
      JSON.stringify({ 'e-q': { sourceId: 's8', at: Date.now() - 25 * 3_600_000 } }),
    );
    const { screen } = await renderDom(
      <RecordAnywhereProvider>
        <RecordingToTextButton
          eventId="e-q"
          eventTitle="Rapat Q"
          timeZone="UTC"
          disabledReason={null}
          onText={() => true}
        />
      </RecordAnywhereProvider>,
    );
    await settle();
    expect(screen.queryByText(NAMESPACES.eventOutcomes.id.recordings.processing)).toBeNull();
  });
});
