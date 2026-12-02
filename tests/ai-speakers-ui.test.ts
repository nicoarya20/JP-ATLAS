/** Text helpers of the speaker-separation test: clock, refused-request and provider-failure sentences in both languages. */
import { describe, expect, it } from 'bun:test';
import { NAMESPACES } from '../app/i18n';
import {
  clockText,
  outcomeFailureText,
  SAMPLE_MAX_MB,
  sampleErrorText,
} from '../app/lib/ai-speakers-api';
import { ApiError } from '../app/lib/http';

const id = NAMESPACES.aiSpeakers.id;
const en = NAMESPACES.aiSpeakers.en;
const refused = (status: number, code: string) =>
  new ApiError({ status, code, message: 'server text' });

describe('clockText', () => {
  it('writes m:ss below an hour and h:mm:ss from an hour', () => {
    expect(clockText(0)).toBe('0:00');
    expect(clockText(65.9)).toBe('1:05');
    expect(clockText(3599)).toBe('59:59');
    expect(clockText(3725)).toBe('1:02:05');
    expect(clockText(-3)).toBe('0:00');
  });
});

describe('sampleErrorText', () => {
  it('maps each refusal code to its own sentence', () => {
    expect(sampleErrorText(refused(400, 'FILE_REQUIRED'), id)).toBe(id.errors.fileRequired);
    expect(sampleErrorText(refused(413, 'FILE_TOO_LARGE'), en)).toBe(
      `The recording is too large. Choose a file under ${SAMPLE_MAX_MB} MB.`,
    );
    expect(sampleErrorText(refused(415, 'UNSUPPORTED_MEDIA'), id)).toBe(id.errors.badType);
    expect(sampleErrorText(refused(409, 'AI_DISABLED'), en)).toBe(en.errors.notConfigured);
    expect(sampleErrorText(refused(504, 'AI_SAMPLE_TIMEOUT'), id)).toBe(
      'Rekaman terlalu lama diproses untuk uji. Coba berkas berdurasi 15 menit atau kurang.',
    );
    expect(sampleErrorText(refused(504, 'AI_SAMPLE_TIMEOUT'), en)).toBe(en.errors.sampleTimeout);
    expect(sampleErrorText(refused(429, 'AI_TEST_RATE_LIMITED'), id)).toBe(id.errors.rateLimited);
  });
});

describe('outcomeFailureText', () => {
  it('adds the HTTP status and AssemblyAI own sentence when present', () => {
    expect(
      outcomeFailureText(
        { ok: false, latencyMs: 1, failure: 'auth', reason: 'x', httpStatus: 401 },
        en,
      ),
    ).toBe('AssemblyAI rejected the key. Check the key in this slot. (HTTP 401)');
    expect(
      outcomeFailureText(
        {
          ok: false,
          latencyMs: 1,
          failure: 'bad_response',
          reason: 'x',
          providerError: 'File does not contain audio.',
        },
        id,
      ),
    ).toBe(`${id.failure.bad_response} Pesan AssemblyAI: File does not contain audio.`);
  });

  it('has a sentence for every failure kind in both languages', () => {
    expect(Object.keys(en.failure).sort()).toEqual(Object.keys(id.failure).sort());
    for (const text of Object.values(en.failure)) expect(text.length).toBeGreaterThan(10);
  });
});

describe('slot life-cycle copy', () => {
  it('never promises a Default or env fallback the slot does not have', () => {
    for (const t of [id, en]) {
      for (const text of Object.values(t.slot)) expect(text).not.toMatch(/Default|env/);
    }
    expect(id.slot.removed).toBe('Slot dihapus. Pemisah pembicara mati sampai slot disimpan lagi.');
    expect(en.slot.removed).toBe(
      'Slot deleted. Speaker separation is off until a slot is saved again.',
    );
  });
});
