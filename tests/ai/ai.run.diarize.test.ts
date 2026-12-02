/** diarizeAudio: availability, chain, failover and ledger rows with audio seconds (meeting_speakers). */
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import { invalidateAiSlots } from '../../server/ai/ai.resolve';
import { AiNotConfiguredError } from '../../server/ai/ai.run';
import { diarizeAudio, isSpeakerSeparationAvailable } from '../../server/ai/ai.run.diarize';
import { upsertSlot } from '../../server/ai/ai.slots.repo';
import { AiUnavailableError } from '../../server/ai/ai.types';
import { db } from '../../server/db';
import { aiProviderSlot, user } from '../../server/db/schema';
import { aiUsageEvent } from '../../server/db/schema.ai-usage';
import { installProviderStub, jsonResponse, type ProviderCall } from '../support/ai';
import { purgeLedgerForFeatureSlots } from '../support/ai.ledger-cleanup';

const MASTER = 'SIMPLE_PM_AI_MASTER_KEY';
const GROQ = 'GROQ_API_KEY';
const ACTOR = 'ai-run-diarize-actor'; // test-only
const MODELS = ['aai-primary', 'aai-backup']; // test-only
const saved = { m: process.env[MASTER], g: process.env[GROQ] };
const ctx = { feature: 'meeting_speakers', userId: null, source: 'feature' } as const;
const input = { audio: new Blob([new Uint8Array([0x49, 0x44, 0x33, 1])]), language: 'id' };
const fast = { pollIntervalMs: 1, maxWaitMs: 2_000 };

const provider = installProviderStub();
const slot = (role: 'primary' | 'backup', model: string, port: number) =>
  upsertSlot(
    {
      feature: 'meeting_speakers',
      role,
      adapter: 'assemblyai_transcription',
      preset: 'assemblyai',
      apiKey: 'aai-test-key-not-real', // test-only
      baseUrl: `http://localhost:${port}`,
      model,
    },
    ACTOR,
  );

/** AssemblyAI answers: upload, create, one completed poll; `failPort` answers 503 to everything. */
function script(failPort?: number) {
  provider.on((call: ProviderCall) => {
    if (failPort && call.url.includes(`:${failPort}`)) return jsonResponse({}, 503);
    if (call.init.method === 'DELETE') return jsonResponse({ id: 'tr_1' });
    if (call.url.endsWith('/v2/upload')) return jsonResponse({ upload_url: 'https://u.test/1' });
    if (call.init.method === 'POST') return jsonResponse({ id: 'tr_1', status: 'queued' });
    return jsonResponse({
      status: 'completed',
      audio_duration: 42.4,
      utterances: [
        { speaker: 'A', start: 0, end: 900, text: 'Halo.' },
        { speaker: 'B', start: 1000, end: 2000, text: 'Mulai.' },
      ],
    });
  });
}

async function rows() {
  await Bun.sleep(60);
  const all = await db.select().from(aiUsageEvent).where(inArray(aiUsageEvent.model, MODELS));
  return all.sort((a, b) => a.attempt - b.attempt);
}

async function cleanup() {
  await purgeLedgerForFeatureSlots(['meeting_speakers']);
  await db.delete(aiUsageEvent).where(inArray(aiUsageEvent.model, MODELS));
  await db.delete(aiProviderSlot).where(eq(aiProviderSlot.feature, 'meeting_speakers'));
  await db.delete(user).where(eq(user.id, ACTOR));
}

beforeEach(async () => {
  process.env[MASTER] = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
  process.env[GROQ] = 'gsk-test-not-real'; // test-only: proves there is no env fallback
  await cleanup();
  await db.insert(user).values({
    id: ACTOR,
    name: 'Diarize',
    email: 'ai-run-diarize@example.test',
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

describe('diarizeAudio', () => {
  it('is off and throws AiNotConfiguredError without a slot, even with GROQ_API_KEY', async () => {
    expect(await isSpeakerSeparationAvailable()).toBe(false);
    await expect(diarizeAudio(ctx, input, fast)).rejects.toBeInstanceOf(AiNotConfiguredError);
  });

  it('returns numbered speakers and records one ok row with the audio seconds', async () => {
    await slot('primary', 'aai-primary', 8091);
    script();
    expect(await isSpeakerSeparationAvailable()).toBe(true);
    const r = await diarizeAudio(ctx, input, fast);
    expect(r.speakerCount).toBe(2);
    expect(r.utterances.map((u) => u.speaker)).toEqual([1, 2]);
    const [row] = await rows();
    expect(row).toMatchObject({
      feature: 'meeting_speakers',
      status: 'ok',
      attempt: 1,
      adapter: 'assemblyai_transcription',
      audioSeconds: 42,
    });
  });

  it('fails over to the backup on a 503 and records both attempts', async () => {
    await slot('primary', 'aai-primary', 8091);
    await slot('backup', 'aai-backup', 8092);
    script(8091);
    const r = await diarizeAudio(ctx, input, fast);
    expect(r.speakerCount).toBe(2);
    const [first, second] = await rows();
    expect(first).toMatchObject({
      status: 'error',
      failureKind: 'http_server',
      audioSeconds: null,
    });
    expect(second).toMatchObject({ status: 'ok', attempt: 2, slotRole: 'backup' });
  });

  it('throws the provider failure when every slot fails', async () => {
    await slot('primary', 'aai-primary', 8091);
    script(8091);
    const err = await diarizeAudio(ctx, input, fast).catch((e) => e);
    expect(err).toBeInstanceOf(AiUnavailableError);
    expect((err as AiUnavailableError).reason).toBe('http_server');
  });
});
