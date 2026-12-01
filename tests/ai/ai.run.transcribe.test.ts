/** transcribeAudio: chain, failover, ledger rows with audio seconds, and the slot connection test. */
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import { runProviderTest } from '../../server/ai/ai.provider-test';
import { invalidateAiSlots } from '../../server/ai/ai.resolve';
import { AiNotConfiguredError } from '../../server/ai/ai.run';
import { transcribeAudio } from '../../server/ai/ai.run.transcribe';
import { upsertSlot } from '../../server/ai/ai.slots.repo';
import { AiUnavailableError } from '../../server/ai/ai.types';
import { db } from '../../server/db';
import { aiProviderSlot, user } from '../../server/db/schema';
import { aiUsageEvent } from '../../server/db/schema.ai-usage';
import { installProviderStub, jsonResponse } from '../support/ai';
import { purgeLedgerForFeatureSlots } from '../support/ai.ledger-cleanup';

const MASTER = 'SIMPLE_PM_AI_MASTER_KEY';
const GROQ = 'GROQ_API_KEY';
const ACTOR = 'ai-run-transcribe-actor';
const MODELS = ['stt-primary', 'stt-backup'];
const saved = { m: process.env[MASTER], g: process.env[GROQ] };
const ctx = { feature: 'meeting_audio', userId: null, source: 'feature' } as const;
const req = { audio: new Blob(['RIFFxxxx']), filename: 'r.wav', language: 'id' };

const provider = installProviderStub();
const slot = (role: 'primary' | 'backup', model: string, port: number) =>
  upsertSlot(
    {
      feature: 'meeting_audio',
      role,
      adapter: 'openai_transcription',
      preset: 'custom',
      baseUrl: `http://localhost:${port}/v1`,
      model,
    },
    ACTOR,
  );

/** Ledger rows of this file, oldest first (writes are fire-and-forget, so wait briefly). */
async function rows() {
  await Bun.sleep(60);
  const all = await db.select().from(aiUsageEvent).where(inArray(aiUsageEvent.model, MODELS));
  return all.sort((a, b) => a.attempt - b.attempt);
}

async function cleanup() {
  await purgeLedgerForFeatureSlots(['meeting_audio']);
  await db.delete(aiUsageEvent).where(inArray(aiUsageEvent.model, MODELS));
  await db.delete(aiProviderSlot).where(eq(aiProviderSlot.feature, 'meeting_audio'));
  await db.delete(user).where(eq(user.id, ACTOR));
}

beforeEach(async () => {
  process.env[MASTER] = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
  delete process.env[GROQ];
  await cleanup();
  await db.insert(user).values({
    id: ACTOR,
    name: 'STT',
    email: 'ai-run-transcribe@example.test',
    emailVerified: true,
  });
  invalidateAiSlots();
});
afterEach(async () => {
  await cleanup();
  invalidateAiSlots();
});
afterAll(() => {
  if (saved.m === undefined) delete process.env[MASTER];
  else process.env[MASTER] = saved.m;
  if (saved.g === undefined) delete process.env[GROQ];
  else process.env[GROQ] = saved.g;
});

describe('transcribeAudio', () => {
  it('throws AiNotConfiguredError when nothing transcribes', async () => {
    await expect(transcribeAudio(ctx, req)).rejects.toBeInstanceOf(AiNotConfiguredError);
  });

  it('returns the text and records one ok row with the audio seconds', async () => {
    await slot('primary', 'stt-primary', 8081);
    provider.on(() => jsonResponse({ text: ' Halo ', duration: 51.2 }));
    const r = await transcribeAudio(ctx, req);
    expect(r).toMatchObject({ text: 'Halo', durationSeconds: 51 });
    expect(provider.calls[0]?.url).toBe('http://localhost:8081/v1/audio/transcriptions');
    const [row] = await rows();
    expect(row).toMatchObject({
      feature: 'meeting_audio',
      status: 'ok',
      attempt: 1,
      slotRole: 'primary',
      adapter: 'openai_transcription',
      audioSeconds: 51,
      inputTokens: null,
    });
  });

  it('bills the duration hint when the provider reports no length', async () => {
    await slot('primary', 'stt-primary', 8081);
    provider.on(() => jsonResponse({ text: 'x' }));
    const r = await transcribeAudio(ctx, { ...req, durationHintSeconds: 75 });
    expect(r.durationSeconds).toBe(75);
    expect((await rows())[0]?.audioSeconds).toBe(75);
  });

  it('fails over to the backup on a 503 and records both attempts', async () => {
    await slot('primary', 'stt-primary', 8081);
    await slot('backup', 'stt-backup', 8082);
    provider.on((c) =>
      c.url.includes(':8081')
        ? jsonResponse({}, 503)
        : jsonResponse({ text: 'dari cadangan', duration: 10 }),
    );
    const r = await transcribeAudio(ctx, req);
    expect(r.text).toBe('dari cadangan');
    const [first, second] = await rows();
    expect(first).toMatchObject({
      status: 'error',
      failureKind: 'http_server',
      audioSeconds: null,
    });
    expect(second).toMatchObject({
      status: 'ok',
      attempt: 2,
      slotRole: 'backup',
      audioSeconds: 10,
    });
  });

  it('does not fail over on a 413 and throws too_large', async () => {
    await slot('primary', 'stt-primary', 8081);
    await slot('backup', 'stt-backup', 8082);
    provider.on(() => jsonResponse({}, 413));
    const err = await transcribeAudio(ctx, req).catch((e) => e);
    expect(err).toBeInstanceOf(AiUnavailableError);
    expect(err.reason).toBe('too_large');
    expect(provider.calls).toHaveLength(1);
  });
});

describe('connection test of a transcription slot', () => {
  const cfg = {
    provider: 'anthropic',
    keyRecognized: true,
    auth: 'bearer',
    apiKey: '',
    baseUrl: 'http://localhost:8080/v1',
    model: 'whisper-large-v3-turbo',
    timeoutMs: 5000,
    maxTokens: 1,
    adapter: 'openai_transcription',
  } as const;

  it('sends a silent 16 kHz mono WAV and passes on a 2xx with an empty text', async () => {
    provider.on(() => jsonResponse({ text: '' }));
    const r = await runProviderTest(cfg, 'meeting_audio', null);
    expect(r.ok).toBe(true);
    const file = provider.calls[0]?.init.body as FormData;
    const wav = new DataView(await (file.get('file') as File).arrayBuffer());
    expect(
      String.fromCharCode(wav.getUint8(0), wav.getUint8(1), wav.getUint8(2), wav.getUint8(3)),
    ).toBe('RIFF');
    expect(wav.getUint16(22, true)).toBe(1); // mono
    expect(wav.getUint32(24, true)).toBe(16_000);
    expect(wav.getUint32(40, true)).toBe(16_000); // 0.5 s of 16-bit samples
    await Bun.sleep(60);
    await db.delete(aiUsageEvent).where(eq(aiUsageEvent.model, 'whisper-large-v3-turbo'));
  });

  it('reports a rejected key in Indonesian', async () => {
    provider.on(() => jsonResponse({}, 401));
    const r = await runProviderTest(cfg, 'meeting_audio', null);
    expect(r).toMatchObject({ ok: false, reason: 'Key ditolak provider', httpStatus: 401 });
    await Bun.sleep(60);
    await db.delete(aiUsageEvent).where(eq(aiUsageEvent.model, 'whisper-large-v3-turbo'));
  });
});
