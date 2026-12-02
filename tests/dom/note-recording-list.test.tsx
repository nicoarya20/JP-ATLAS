/**
 * The recordings list (DOM): an open live row turns "Terputus" on its own once no chunk arrived for
 * LIVE_IDLE_MS, because the list keeps a ticking server clock instead of the page's load time.
 */
import '../support/dom-env';
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { act } from 'react';
import { LIVE_IDLE_MS } from '../../app/components/events/event-recordings.logic';
import {
  LIVE_BADGE_TICK_MS,
  NoteRecordingList,
} from '../../app/components/events/NoteRecordingList';
import { eventRecordingLiveId as L } from '../../app/i18n/eventRecordingLive.id';
import type { RecordingView } from '../../app/lib/events-recordings-api';
import { renderDom, setupDomFile } from '../support/dom-render';

setupDomFile();

const LOADED = Date.parse('2026-12-02T03:00:00.000Z'); // test-only

const open: RecordingView = {
  id: 'r1',
  kind: 'audio',
  status: 'recording',
  origin: 'live',
  stale: false,
  mime: 'audio/webm',
  byteSize: 0,
  durationSeconds: null,
  transcript: null,
  errorCode: null,
  rawAvailable: false,
  playable: false,
  speakers: null,
  live: { lastChunkAt: new Date(LOADED).toISOString() },
  createdAt: new Date(LOADED).toISOString(),
  deleteRawAfter: new Date(LOADED).toISOString(),
  uploadedBy: { id: 'u1', name: 'Ani' },
};

let clock = 0;
let ticks: Array<() => void> = [];
let nowSpy: ReturnType<typeof spyOn>;
let intervalSpy: ReturnType<typeof spyOn>;

beforeEach(() => {
  clock = 1_000_000; // test-only: device clock, deliberately unrelated to server time
  ticks = [];
  nowSpy = spyOn(Date, 'now').mockImplementation(() => clock);
  const real = globalThis.setInterval;
  intervalSpy = spyOn(globalThis, 'setInterval').mockImplementation(((
    fn: () => void,
    ms?: number,
  ) => {
    if (ms === LIVE_BADGE_TICK_MS) ticks.push(fn);
    return real(() => {}, 1 << 30);
  }) as typeof setInterval);
});
afterEach(() => {
  nowSpy.mockRestore();
  intervalSpy.mockRestore();
});

describe('NoteRecordingList', () => {
  test('an open live row turns interrupted once the idle threshold passes', async () => {
    const { screen } = await renderDom(
      <NoteRecordingList
        eventId="e1"
        timeZone="Asia/Jakarta"
        initial={[open]}
        loadedAt={LOADED}
        canWrite
        viewerId="u1"
        canManage
        onInsert={() => true}
      />,
    );
    expect(screen.queryByText(L.badges.interrupted)).toBeNull();
    expect(ticks).toHaveLength(1);
    clock += LIVE_IDLE_MS + LIVE_BADGE_TICK_MS;
    await act(async () => ticks[0]?.());
    expect(screen.getByText(L.badges.interrupted)).toBeTruthy();
  });
});
