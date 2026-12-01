/** `meeting_audio` resolution: never the default slot or the chat env; Groq from GROQ_API_KEY only when empty. */
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import {
  describeSources,
  invalidateAiSlots,
  isMeetingAudioAvailable,
  resolveAi,
  resolveCandidates,
} from '../../server/ai/ai.resolve';
import { upsertSlot } from '../../server/ai/ai.slots.repo';
import { db } from '../../server/db';
import { aiProviderSlot, user } from '../../server/db/schema';

const MASTER = 'SIMPLE_PM_AI_MASTER_KEY';
const CHAT_ENV = 'SIMPLE_PM_AI';
const GROQ_ENV = 'GROQ_API_KEY';
const ACTOR = 'ai-resolve-audio-actor';
const saved = { m: process.env[MASTER], c: process.env[CHAT_ENV], g: process.env[GROQ_ENV] };
const newMaster = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');

const defaultSlot = () =>
  upsertSlot(
    {
      feature: 'default',
      adapter: 'openai_chat',
      preset: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      model: 'chat-model',
      apiKey: 'sk-test-default-key', // test-only
    },
    ACTOR,
  );
const audioSlot = (role: 'primary' | 'backup' = 'primary', model = 'whisper-slot') =>
  upsertSlot(
    {
      feature: 'meeting_audio',
      role,
      adapter: 'openai_transcription',
      preset: 'custom',
      baseUrl: 'http://localhost:8080/v1',
      model,
      timeoutMs: 250_000,
    },
    ACTOR,
  );

async function cleanup() {
  await db
    .delete(aiProviderSlot)
    .where(inArray(aiProviderSlot.feature, ['default', 'meeting_audio']));
  await db.delete(user).where(eq(user.id, ACTOR));
}

beforeEach(async () => {
  process.env[MASTER] = newMaster();
  delete process.env[CHAT_ENV];
  delete process.env[GROQ_ENV];
  await cleanup();
  await db.insert(user).values({
    id: ACTOR,
    name: 'Audio',
    email: 'ai-resolve-audio@example.test',
    emailVerified: true,
  });
  invalidateAiSlots();
});
afterEach(async () => {
  await cleanup();
  invalidateAiSlots();
});
afterAll(() => {
  for (const [k, v] of [
    [MASTER, saved.m],
    [CHAT_ENV, saved.c],
    [GROQ_ENV, saved.g],
  ] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe('meeting_audio resolution', () => {
  it('never falls back to the default slot or the chat env config', async () => {
    await defaultSlot();
    process.env[CHAT_ENV] = 'sk-ant-env-key'; // test-only
    invalidateAiSlots();
    expect(await resolveAi('meeting_audio')).toBeNull();
    expect(await resolveCandidates('meeting_audio')).toEqual([]);
    expect(await isMeetingAudioAvailable()).toBe(false);
    const row = (await describeSources()).features.find((f) => f.feature === 'meeting_audio');
    expect(row).toMatchObject({ active: 'none', usable: false });
  });

  it('uses its own slot (keyless custom whisper-server) with a long timeout', async () => {
    await audioSlot();
    const r = await resolveAi('meeting_audio');
    expect(r).toMatchObject({
      adapter: 'openai_transcription',
      source: 'db',
      model: 'whisper-slot',
      timeoutMs: 250_000,
    });
    expect(await isMeetingAudioAvailable()).toBe(true);
  });

  it('puts the backup slot after the primary and skips the Groq fallback', async () => {
    process.env[GROQ_ENV] = 'gsk_test_not_real'; // test-only
    await audioSlot('primary', 'p');
    await audioSlot('backup', 'b');
    const chain = await resolveCandidates('meeting_audio');
    expect(chain.map((c) => [c.slotRole, c.cfg.model])).toEqual([
      ['primary', 'p'],
      ['backup', 'b'],
    ]);
  });

  it('uses Groq from GROQ_API_KEY only when the slot is empty, read at call time', async () => {
    expect(await isMeetingAudioAvailable()).toBe(false);
    process.env[GROQ_ENV] = 'gsk_test_not_real'; // test-only
    expect(await resolveAi('meeting_audio')).toMatchObject({
      adapter: 'openai_transcription',
      source: 'env',
      baseUrl: 'https://api.groq.com/openai/v1',
      model: 'whisper-large-v3-turbo',
      apiKey: 'gsk_test_not_real',
    });
    expect(await isMeetingAudioAvailable()).toBe(true);
    expect(
      (await describeSources()).features.find((f) => f.feature === 'meeting_audio'),
    ).toMatchObject({
      active: 'env',
    });
    process.env[GROQ_ENV] = '  ';
    expect(await isMeetingAudioAvailable()).toBe(false);
  });

  it('does not let a GROQ_API_KEY leak into other features', async () => {
    process.env[GROQ_ENV] = 'gsk_test_not_real'; // test-only
    expect(await resolveAi('task_draft')).toBeNull();
  });
});
