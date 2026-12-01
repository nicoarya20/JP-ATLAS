/** Photo of the minutes → text: the request it sends, every answer it accepts or refuses, the limiter. */
import { afterAll, afterEach, beforeAll, describe, expect, it, spyOn } from 'bun:test';
import { aiFailureResponse, aiRateLimitedResponse } from '../../server/ai/ai.respond';
import {
  MEETING_AI_RATE_MAX,
  MEETING_AI_TIMEOUT_MS,
  MEETING_OUTCOMES_TIMEOUT_MS,
  MEETING_PHOTO_MAX_TOKENS,
} from '../../server/ai/meeting.limits';
import { PHOTO_TOOL_NAME } from '../../server/ai/meeting-photo.prompt';
import {
  checkMeetingAiRate,
  normalizeTranscript,
  transcribePhoto,
} from '../../server/ai/meeting-photo.service';
import { logger } from '../../server/logger';
import { installProviderStub, jsonResponse } from '../support/ai';
import { purgeEnvLedgerSince } from '../support/ai.ledger-cleanup';

const BYTES = new TextEncoder().encode('fake-png-bytes'); // test-only
const INPUT = { bytes: BYTES, mime: 'image/png' as const, eventTitle: 'Rapat mingguan' };
const SECRET = 'Rina siapkan anggaran rahasia'; // test-only: must never reach a log

const provider = installProviderStub();
const answer = (input: unknown, extra: Record<string, unknown> = {}) =>
  provider.on(() =>
    jsonResponse({
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', name: PHOTO_TOOL_NAME, input }],
      ...extra,
    }),
  );

const saved = process.env.SIMPLE_PM_AI;
const infoSpy = spyOn(logger, 'info').mockImplementation(() => undefined);
const warnSpy = spyOn(logger, 'warn').mockImplementation(() => undefined);
const fileStart = new Date();
beforeAll(() => {
  process.env.SIMPLE_PM_AI = 'test-key-not-real'; // test-only
});
afterAll(async () => {
  await purgeEnvLedgerSince(fileStart, ['meeting_photo']);
  if (saved === undefined) delete process.env.SIMPLE_PM_AI;
  else process.env.SIMPLE_PM_AI = saved;
  infoSpy.mockRestore();
  warnSpy.mockRestore();
});
afterEach(() => {
  infoSpy.mockClear();
  warnSpy.mockClear();
});

const logged = () => JSON.stringify([...infoSpy.mock.calls, ...warnSpy.mock.calls]);

describe('transcribePhoto', () => {
  it('sends the photo as a base64 image block with the meeting timeout and token ceiling', async () => {
    answer({ text: 'Agenda', legibility: 'full' });
    await transcribePhoto(INPUT);
    const body = provider.calls[0]?.body;
    const [image, text] = body.messages[0].content;
    expect(image).toEqual({
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/png',
        data: Buffer.from(BYTES).toString('base64'),
      },
    });
    expect(text.text).toContain('Rapat mingguan');
    expect(body.max_tokens).toBe(MEETING_PHOTO_MAX_TOKENS);
    expect(body.tool_choice).toEqual({ type: 'tool', name: PHOTO_TOOL_NAME });
    expect(body.system).toContain('[tidak terbaca]');
    expect(MEETING_AI_TIMEOUT_MS).toBe(45_000);
    expect(MEETING_OUTCOMES_TIMEOUT_MS).toBe(60_000); // 100k-char minutes: the full chat ceiling
  });

  it('returns a fully legible text, trimmed and with blank-line runs collapsed', async () => {
    answer({ text: `  ${SECRET}\n\n\n\n- anggaran  \n`, legibility: 'full' });
    expect(await transcribePhoto(INPUT, { eventId: 'e1' })).toEqual({
      ok: true,
      text: `${SECRET}\n\n- anggaran`,
      legibility: 'full',
    });
    expect(logged()).not.toContain('Rina');
    expect(logged()).toContain('e1');
  });

  it('returns a partly legible text as partial', async () => {
    answer({ text: 'Rapat [tidak terbaca] Jumat', legibility: 'partial' });
    expect(await transcribePhoto(INPUT)).toEqual({
      ok: true,
      text: 'Rapat [tidak terbaca] Jumat',
      legibility: 'partial',
    });
  });

  it('refuses an illegible photo or an empty text as unreadable', async () => {
    answer({ text: '', legibility: 'none' });
    expect(await transcribePhoto(INPUT)).toEqual({ ok: false, reason: 'unreadable' });
    answer({ text: ' \n\n ', legibility: 'full' });
    expect(await transcribePhoto(INPUT)).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('treats a cut-off or malformed answer as unavailable, logging no content', async () => {
    answer({ text: SECRET, legibility: 'full' }, { stop_reason: 'max_tokens' });
    expect(await transcribePhoto(INPUT)).toEqual({ ok: false, reason: 'unavailable' });
    answer({ text: SECRET, legibility: 'maybe' });
    expect(await transcribePhoto(INPUT)).toEqual({ ok: false, reason: 'unavailable' });
    provider.http(500, { error: SECRET });
    expect(await transcribePhoto(INPUT)).toEqual({ ok: false, reason: 'unavailable' });
    expect(logged()).not.toContain('Rina');
  });

  it('answers disabled without a key and never calls the provider', async () => {
    delete process.env.SIMPLE_PM_AI;
    try {
      expect(await transcribePhoto(INPUT)).toEqual({ ok: false, reason: 'disabled' });
      expect(provider.calls).toHaveLength(0);
    } finally {
      process.env.SIMPLE_PM_AI = 'test-key-not-real'; // test-only
    }
  });
});

describe('normalizeTranscript', () => {
  it('drops control characters and normalises line endings', () => {
    expect(normalizeTranscript('a\r\n\r\n\r\n\r\nb\u0007')).toBe('a\n\nb');
  });
});

describe('checkMeetingAiRate', () => {
  it(`allows ${MEETING_AI_RATE_MAX} calls per user per window, then asks to wait`, () => {
    const user = `rate-${crypto.randomUUID()}`; // test-only
    for (let i = 0; i < MEETING_AI_RATE_MAX; i++) {
      expect(checkMeetingAiRate(user)).toEqual({ limited: false });
    }
    const r = checkMeetingAiRate(user);
    expect(r.limited).toBe(true);
    if (r.limited) expect(r.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(checkMeetingAiRate(`other-${user}`)).toEqual({ limited: false });
  });
});

describe('ai.respond', () => {
  it.each([
    ['disabled', 503, 'AI_DISABLED'],
    ['unavailable', 502, 'AI_UNAVAILABLE'],
    ['unreadable', 422, 'PHOTO_UNREADABLE'],
    ['empty', 400, 'TEXT_EMPTY'],
    ['too_long', 400, 'TEXT_TOO_LONG'],
  ] as const)('maps %s to %i %s', (reason, http, code) => {
    const r = aiFailureResponse(reason);
    expect(r.http).toBe(http);
    expect(r.body.code).toBe(code);
    expect(r.body.error.length).toBeGreaterThan(0);
  });

  it('maps a rate limit to 429 with the seconds in the message and Retry-After', () => {
    const r = aiRateLimitedResponse(12.2);
    expect(r).toMatchObject({
      http: 429,
      body: { code: 'RATE_LIMITED', retryAfterSeconds: 13 },
      headers: { 'retry-after': '13' },
    });
    expect(r.body.error).toContain('13 detik');
    expect(aiFailureResponse('unreadable').body.error).toBe(
      'Tulisan di foto tidak terbaca. Coba foto lebih dekat dan terang, atau ketik saja.',
    );
  });
});
