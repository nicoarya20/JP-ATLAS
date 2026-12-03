/** Pure rules of the recording flow: size pre-check, polling decision, messages, inserted block, length guard. */
import { describe, expect, it } from 'bun:test';
import { RECORDING_COPY } from '../../app/components/events/event-recordings.copy';
import {
  blockFits,
  checkRecordingSize,
  formatDuration,
  isSeparating,
  LIVE_IDLE_MS,
  listNeedsPolling,
  liveBadge,
  liveSessionKey,
  parseLiveSession,
  pollDecision,
  recordingBlock,
  recordingErrorMessage,
  recordingText,
  sentDurationSeconds,
  speakerSamples,
} from '../../app/components/events/event-recordings.logic';
import { EVENT_NOTE_BODY_MAX } from '../../server/event/events.dto';
import { NOTE_AUDIO_MAX_BYTES } from '../../server/event/note-recordings.storage';

describe('checkRecordingSize', () => {
  it('accepts a file at the limit and refuses one byte over, naming its size', () => {
    expect(checkRecordingSize(NOTE_AUDIO_MAX_BYTES)).toBeNull();
    const msg = checkRecordingSize(NOTE_AUDIO_MAX_BYTES + 1);
    expect(msg).toContain('50,0 MB');
    expect(msg).toContain('melebihi batas 50 MB');
    expect(msg).toContain('atau pakai Rekam rapat');
    expect(checkRecordingSize(NOTE_AUDIO_MAX_BYTES + 1, 'en')).toContain('or use Record meeting');
  });
});

describe('recordingErrorMessage for a file over Groq’s limit', () => {
  it('names the speaker-separation slot in both languages', () => {
    expect(recordingErrorMessage('SPEAKERS_REQUIRED', 'id')).toContain('AI Pemisah pembicara');
    expect(recordingErrorMessage('SPEAKERS_REQUIRED', 'en')).toContain('Speaker separation');
  });
});

describe('pollDecision', () => {
  it('maps each state of a recording to what the poller does', () => {
    expect(pollDecision({ status: 'pending', stale: false })).toBe('wait');
    expect(pollDecision({ status: 'pending', stale: true })).toBe('stale');
    expect(pollDecision({ status: 'done', stale: false })).toBe('done');
    expect(pollDecision({ status: 'failed', stale: false })).toBe('failed');
  });

  it('waits while speakers are separated, so the text is inserted once, after they settle', () => {
    const sp = (status: 'pending' | 'done' | 'failed', stale = false) => ({ status, stale });
    const done = { status: 'done' as const, stale: false };
    expect(pollDecision({ ...done, speakers: sp('pending') })).toBe('wait');
    expect(isSeparating({ ...done, speakers: sp('pending') })).toBe(true);
    expect(pollDecision({ ...done, speakers: sp('pending', true) })).toBe('done');
    expect(pollDecision({ ...done, speakers: sp('done') })).toBe('done');
    expect(pollDecision({ ...done, speakers: sp('failed') })).toBe('done');
    expect(pollDecision({ ...done, speakers: null })).toBe('done');
    expect(pollDecision({ status: 'recording', stale: false })).toBe('wait');
  });

  it('keeps the list polling only for running work', () => {
    const done = { status: 'done' as const, stale: false };
    expect(listNeedsPolling([done, { status: 'pending', stale: false }])).toBe(true);
    expect(listNeedsPolling([{ ...done, speakers: { status: 'pending', stale: false } }])).toBe(
      true,
    );
    expect(listNeedsPolling([done, { status: 'pending', stale: true }])).toBe(false);
    expect(listNeedsPolling([{ status: 'recording', stale: false }])).toBe(false);
  });
});

describe('recordingText and speakerSamples', () => {
  const utterances = [
    { speaker: 1, startMs: 0, endMs: 900, text: 'Selamat pagi.' },
    { speaker: 1, startMs: 1000, endMs: 1500, text: 'Kita mulai.' },
    { speaker: 2, startMs: 2000, endMs: 2600, text: '  ' },
    { speaker: 2, startMs: 3000, endMs: 3900, text: 'Siap.' },
  ];
  const speakers = (names: Record<string, string>) => ({ utterances, names });

  it('labels turns in the reader language and uses given names', () => {
    expect(recordingText('plain', speakers({}), 'Speaker')).toBe(
      'Speaker 1: Selamat pagi. Kita mulai.\nSpeaker 2: Siap.',
    );
    expect(recordingText('plain', speakers({ '2': 'Budi' }), 'Pembicara')).toBe(
      'Pembicara 1: Selamat pagi. Kita mulai.\nBudi: Siap.',
    );
  });

  it('falls back to the plain transcript without separated speakers', () => {
    expect(recordingText('plain', null, 'Speaker')).toBe('plain');
    expect(recordingText('plain', { utterances: [], names: {} }, 'Speaker')).toBe('plain');
    expect(recordingText(null, null, 'Speaker')).toBe('');
  });

  it('takes the first spoken line of each speaker as its sample', () => {
    expect(speakerSamples(utterances).map((u) => [u.speaker, u.startMs])).toEqual([
      [1, 0],
      [2, 3000],
    ]);
  });
});

describe('liveBadge', () => {
  const created = '2026-12-02T08:00:00.000Z';
  const t0 = Date.parse(created);
  const open = { status: 'recording' as const, live: { lastChunkAt: created } };
  it('an open live row is recording until no chunk arrived for LIVE_IDLE_MS', () => {
    expect(liveBadge(open, t0 + 60_000)).toBe('recording');
    expect(liveBadge(open, t0 + LIVE_IDLE_MS)).toBe('recording');
    expect(liveBadge(open, t0 + LIVE_IDLE_MS + 1)).toBe('interrupted');
  });
  it('counts from the last chunk, not from the start of a long meeting', () => {
    const later = {
      status: 'recording' as const,
      live: { lastChunkAt: '2026-12-02T10:30:00.000Z' },
    };
    expect(liveBadge(later, Date.parse('2026-12-02T10:32:00.000Z'))).toBe('recording');
  });
  it('is null once the row left recording', () => {
    expect(liveBadge({ status: 'done', live: null }, t0 + 99 * 3_600_000)).toBeNull();
  });
});

describe('sentDurationSeconds', () => {
  const createdAt = '2026-12-02T08:00:00.000Z';
  it('runs from the start to the last chunk, capped at 3 hours', () => {
    const at = (iso: string) => ({ createdAt, live: { lastChunkAt: iso } });
    expect(sentDurationSeconds(at('2026-12-02T08:20:30.400Z'))).toBe(1230);
    expect(sentDurationSeconds(at('2026-12-02T13:00:00.000Z'))).toBe(3 * 3600);
    expect(sentDurationSeconds({ createdAt, live: null })).toBe(0);
  });
});

describe('parseLiveSession', () => {
  it('reads valid meta and rejects missing or malformed values', () => {
    const meta = { sourceId: 's1', pieces: 3, parts: 12, durationMs: 61_000 };
    expect(parseLiveSession(JSON.stringify(meta))).toEqual(meta);
    expect(parseLiveSession(null)).toBeNull();
    expect(parseLiveSession('{not json')).toBeNull();
    expect(parseLiveSession(JSON.stringify({ ...meta, pieces: -1 }))).toBeNull();
    expect(parseLiveSession(JSON.stringify({ ...meta, sourceId: '' }))).toBeNull();
    expect(liveSessionKey('e1')).toBe('live-recording:e1');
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
