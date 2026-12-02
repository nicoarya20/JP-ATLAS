/** labelledTranscript / speakerLabel: pure, shared with the browser. */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DIARIZE_MAX_WAIT_MS } from '../../server/ai/adapters/assemblyai.adapter';
import {
  labelledTranscript,
  NOTE_SPEAKERS_STUCK_MS,
  SPEAKER_DEFAULT_LABEL,
  SPEAKERS_WAIT_BASE_MS,
  SPEAKERS_WAIT_MAX_MS,
  speakerLabel,
  speakersStuckMs,
  speakersWaitMs,
} from '../../server/event/note-speakers.format';

const u = (speaker: number, text: string) => ({ speaker, startMs: 0, endMs: 0, text });

describe('labelledTranscript', () => {
  it('merges consecutive lines of one speaker and labels each turn', () => {
    const text = labelledTranscript(
      [u(1, 'Halo.'), u(1, 'Mulai ya.'), u(2, 'Siap.'), u(1, 'Oke.')],
      {},
      SPEAKER_DEFAULT_LABEL,
    );
    expect(text).toBe('Pembicara 1: Halo. Mulai ya.\nPembicara 2: Siap.\nPembicara 1: Oke.');
  });

  it('uses given names, falls back for blank ones, and skips empty utterances', () => {
    const text = labelledTranscript(
      [u(1, 'A'), u(2, '  '), u(1, 'B'), u(2, 'C')],
      { '1': 'Budi', '2': '  ' },
      'Speaker',
    );
    expect(text).toBe('Budi: A B\nSpeaker 2: C');
  });

  it('is empty for no utterances', () => {
    expect(labelledTranscript([], {}, SPEAKER_DEFAULT_LABEL)).toBe('');
  });
});

describe('speaker module', () => {
  it('speakerLabel trims a given name', () => {
    expect(speakerLabel(3, { '3': ' Sari ' }, 'Pembicara')).toBe('Sari');
  });

  it('the stuck threshold is longer than the adapter wait', () => {
    expect(NOTE_SPEAKERS_STUCK_MS).toBeGreaterThan(DIARIZE_MAX_WAIT_MS);
  });

  it('the separation wait grows with half the audio length, up to the cap', () => {
    expect(speakersWaitMs(null)).toBe(SPEAKERS_WAIT_BASE_MS);
    expect(speakersWaitMs(600)).toBe(SPEAKERS_WAIT_BASE_MS + 300_000);
    expect(speakersWaitMs(3 * 3600)).toBe(SPEAKERS_WAIT_MAX_MS);
    expect(speakersStuckMs(600)).toBeGreaterThan(speakersWaitMs(600));
  });

  it('format.ts has no runtime imports, so the browser bundle can use it', () => {
    const src = readFileSync(
      path.join(import.meta.dir, '../../server/event/note-speakers.format.ts'),
      'utf8',
    );
    const imports = src.match(/^import .*$/gm) ?? [];
    expect(imports.every((line) => line.startsWith('import type '))).toBe(true);
  });
});
