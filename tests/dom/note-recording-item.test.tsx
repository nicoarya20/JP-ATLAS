/**
 * One recording in the minutes (DOM): labelled text, player, badges, and "Ubah nama pembicara" with a
 * play button per speaker that jumps to its first line and a Save that PUTs the names.
 */
import '../support/dom-env';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { LIVE_IDLE_MS } from '../../app/components/events/event-recordings.logic';
import { NoteRecordingItem } from '../../app/components/events/NoteRecordingItem';
import { eventRecordingLiveId as L } from '../../app/i18n/eventRecordingLive.id';
import type { RecordingView } from '../../app/lib/events-recordings-api';
import { fireEvent, renderDom, settle, setupDomFile, within } from '../support/dom-render';

setupDomFile();

const CREATED = '2026-12-02T03:00:00.000Z'; // test-only
const NOW = Date.parse(CREATED) + 60_000;
const UTTERANCES = [
  { speaker: 1, startMs: 0, endMs: 900, text: 'Selamat pagi semua.' },
  { speaker: 2, startMs: 3000, endMs: 3900, text: 'Siap, kita mulai.' },
];

function recording(over: Partial<RecordingView> = {}): RecordingView {
  return {
    id: 'r1',
    kind: 'audio',
    status: 'done',
    origin: 'live',
    stale: false,
    mime: 'audio/webm',
    byteSize: 1000,
    durationSeconds: 65,
    transcript: 'teks polos',
    errorCode: null,
    rawAvailable: true,
    playable: true,
    speakers: {
      status: 'done',
      stale: false,
      count: 2,
      names: { '2': 'Budi' },
      errorCode: null,
    },
    live: null,
    createdAt: CREATED,
    deleteRawAfter: CREATED,
    uploadedBy: { id: 'u1', name: 'Ani' },
    ...over,
  };
}

let calls: Array<{ url: string; method: string; body: unknown }>;
const realFetch = globalThis.fetch;
// Read in beforeEach: in a full DOM run the globals are installed per file, after module load.
let realPlay: HTMLMediaElement['play'];

beforeEach(() => {
  realPlay = HTMLMediaElement.prototype.play;
  calls = [];
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ url, method: init.method ?? 'GET', body });
    if (url.endsWith('/speakers') && !init.method) {
      const speakers = { utterances: UTTERANCES, names: { '2': 'Budi' }, count: 2 };
      return new Response(JSON.stringify({ speakers }), { status: 200 });
    }
    return new Response(JSON.stringify({ source: recording(), items: [] }), { status: 200 });
  }) as unknown as typeof fetch;
  HTMLMediaElement.prototype.play = mock(() => Promise.resolve());
});
afterEach(() => {
  globalThis.fetch = realFetch;
  HTMLMediaElement.prototype.play = realPlay;
});

async function renderItem(item: RecordingView, onInsert = mock(() => true)) {
  const view = await renderDom(
    <NoteRecordingItem
      item={item}
      eventId="e1"
      timeZone="Asia/Jakarta"
      canWrite
      canDelete
      canRename
      participants={['Budi Santoso', 'Citra']}
      nowMs={NOW}
      onInsert={onInsert}
    />,
  );
  return { ...view, onInsert };
}

/** The name input of a speaker row (the Autocomplete's dropdown carries the same label). */
const nameInput = (dialog: ReturnType<typeof within>, label: string): HTMLInputElement => {
  const all: HTMLElement[] = dialog.getAllByLabelText(L.speakers.nameLabel(label));
  return all.find((el) => el instanceof HTMLInputElement) as HTMLInputElement;
};

describe('NoteRecordingItem', () => {
  test('shows the plain text, the length and a player; Sisipkan loads the labelled lines', async () => {
    const { screen, onInsert } = await renderItem(recording());
    expect(screen.getByText('teks polos')).toBeTruthy();
    expect(screen.getByText('01:05')).toBeTruthy();
    const audio = document.querySelector('audio') as HTMLAudioElement;
    expect(audio.getAttribute('preload')).toBe('none');
    expect(audio.getAttribute('src')).toBe('/api/app/events/e1/note/recordings/r1/audio');
    expect(calls).toHaveLength(0); // the list item fetches nothing up front
    fireEvent.click(screen.getByRole('button', { name: 'Sisipkan' }));
    for (let i = 0; i < 3; i++) await settle();
    expect(calls.map((c) => c.url)).toEqual(['/api/app/events/e1/note/recordings/r1/speakers']);
    expect(onInsert).toHaveBeenCalledTimes(1);
    expect((onInsert.mock.calls[0] as unknown as [string])[0]).toContain('Budi: Siap');
  });

  test('while speakers are separated: a badge, no text to insert and no rename yet', async () => {
    const pending = {
      ...(recording().speakers as NonNullable<RecordingView['speakers']>),
      status: 'pending' as const,
      utterances: null,
    };
    const { screen } = await renderItem(recording({ speakers: pending }));
    expect(screen.getByText(L.badges.separating)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sisipkan' })).toBeNull();
    expect(screen.queryByRole('button', { name: L.speakers.open })).toBeNull();
  });

  test('an open live row without chunks for a while is interrupted and has no player', async () => {
    const item = recording({
      status: 'recording',
      playable: false,
      speakers: null,
      transcript: null,
      live: { lastChunkAt: new Date(NOW - LIVE_IDLE_MS - 1).toISOString() },
    });
    const { screen } = await renderItem(item);
    expect(screen.getByText(L.badges.interrupted)).toBeTruthy();
    expect(document.querySelector('audio')).toBeNull();
  });

  test('an open live row with a recent chunk shows as recording', async () => {
    const item = recording({
      status: 'recording',
      playable: false,
      speakers: null,
      transcript: null,
      live: { lastChunkAt: CREATED },
    });
    const { screen } = await renderItem(item);
    expect(screen.queryByText(L.badges.interrupted)).toBeNull();
  });

  test('rename: a row per speaker, play jumps to its first line, Save PUTs the names', async () => {
    const { screen } = await renderItem(recording());
    fireEvent.click(screen.getByRole('button', { name: L.speakers.open }));
    for (let i = 0; i < 3; i++) await settle();
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('Siap, kita mulai.')).toBeTruthy();
    const second = nameInput(dialog, 'Pembicara 2');
    expect(second.value).toBe('Budi');

    fireEvent.click(dialog.getByRole('button', { name: L.speakers.play('Pembicara 2') }));
    const audio = screen.getByRole('dialog').querySelector('audio') as HTMLAudioElement;
    expect(audio.currentTime).toBe(3);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);

    const first = nameInput(dialog, 'Pembicara 1');
    fireEvent.change(first, { target: { value: '  Citra ' } });
    fireEvent.change(second, { target: { value: '' } });
    fireEvent.click(dialog.getByRole('button', { name: L.speakers.save }));
    for (let i = 0; i < 3; i++) await settle();
    const put = calls.find((c) => c.method === 'PUT');
    expect(put?.url).toBe('/api/app/events/e1/note/recordings/r1/speakers');
    expect(put?.body).toEqual({ names: { '1': 'Citra', '2': '' } });
  });
});
