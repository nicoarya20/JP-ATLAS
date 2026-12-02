/** Pure rules of the recording flow: size pre-check, polling decision, messages, inserted block, length guard. */
import { describe, expect, it } from 'bun:test';
import { RECORDING_COPY } from '../../app/components/events/event-recordings.copy';
import {
  blockFits,
  checkRecordingSize,
  formatDuration,
  pollDecision,
  recordingBlock,
  recordingErrorMessage,
} from '../../app/components/events/event-recordings.logic';
import { EVENT_NOTE_BODY_MAX } from '../../server/event/events.dto';
import { NOTE_AUDIO_MAX_BYTES } from '../../server/event/note-recordings.storage';

describe('checkRecordingSize', () => {
  it('accepts a file at the limit and refuses one byte over, naming its size', () => {
    expect(checkRecordingSize(NOTE_AUDIO_MAX_BYTES)).toBeNull();
    const msg = checkRecordingSize(NOTE_AUDIO_MAX_BYTES + 1);
    expect(msg).toContain('25,0 MB');
    expect(msg).toContain('melebihi batas 25 MB');
    expect(msg).toContain('atau pakai Rekam rapat');
    expect(checkRecordingSize(NOTE_AUDIO_MAX_BYTES + 1, 'en')).toContain('or use Record meeting');
  });
});

describe('pollDecision', () => {
  it('maps each state of a recording to what the poller does', () => {
    expect(pollDecision({ status: 'pending', stale: false })).toBe('wait');
    expect(pollDecision({ status: 'pending', stale: true })).toBe('stale');
    expect(pollDecision({ status: 'done', stale: false })).toBe('done');
    expect(pollDecision({ status: 'failed', stale: false })).toBe('failed');
  });
});

describe('recordingErrorMessage', () => {
  it('gives an actionable sentence per known code and a fallback for the rest', () => {
    expect(recordingErrorMessage('AUDIO_TOO_LARGE')).toContain('Potong');
    expect(recordingErrorMessage('RAW_DELETED')).toContain('30 hari');
    expect(recordingErrorMessage('AI_UNAVAILABLE')).toContain('Coba lagi');
    expect(recordingErrorMessage('SOMETHING_NEW')).toBe(RECORDING_COPY.unknownError);
    expect(recordingErrorMessage(null)).toBe(RECORDING_COPY.unknownError);
  });
});

describe('formatDuration', () => {
  it('writes mm:ss, with minutes past 59 kept, and a dash when unknown', () => {
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(3725)).toBe('62:05');
    expect(formatDuration(null)).toBe('–');
  });
});

describe('recordingBlock and blockFits', () => {
  it('heads the transcript with the time in the team zone', () => {
    const block = recordingBlock('2026-10-20T03:05:00.000Z', 'Asia/Jakarta', '  halo semua \n');
    expect(block).toBe('— Dari rekaman, 10.05 —\nhalo semua');
  });

  it('refuses a block that would push the minutes past the limit, keeps one that just fits', () => {
    const text = 'a'.repeat(EVENT_NOTE_BODY_MAX - 12);
    expect(blockFits(text, 'b'.repeat(10))).toBe(true);
    expect(blockFits(text, 'b'.repeat(11))).toBe(false);
    expect(blockFits('', 'b'.repeat(EVENT_NOTE_BODY_MAX))).toBe(true);
  });
});
