import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import { AI_FEATURES } from '../../server/ai/ai.features';
import {
  aiAvailable,
  describeSources,
  invalidateAiSlots,
  resolveAi,
} from '../../server/ai/ai.resolve';
import { upsertSlot } from '../../server/ai/ai.slots.repo';
import { db } from '../../server/db';
import { aiProviderSlot, user } from '../../server/db/schema';

const MASTER = 'SIMPLE_PM_AI_MASTER_KEY';
const ENVKEY = 'SIMPLE_PM_AI';
const ACTOR = 'ai-resolve-test-actor';
const FEATURES = ['task_draft', 'project_draft', 'meeting_photo', 'meeting_outcomes'] as const;
const savedMaster = process.env[MASTER];
const savedEnv = process.env[ENVKEY];
const GROQ = 'GROQ_API_KEY';
const savedGroq = process.env[GROQ];
const newMaster = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');

const slot = (feature: (typeof AI_FEATURES)[number], over: Record<string, unknown> = {}) =>
  upsertSlot(
    {
      feature,
      adapter: 'openai_chat',
      preset: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      model: `model-${feature}`,
      apiKey: `sk-test-${feature}-key`, // test-only
      ...over,
    },
    ACTOR,
  );

async function cleanup() {
  await db.delete(aiProviderSlot).where(inArray(aiProviderSlot.feature, [...AI_FEATURES]));
  await db.delete(user).where(eq(user.id, ACTOR));
}

beforeEach(async () => {
  process.env[MASTER] = newMaster();
  delete process.env[ENVKEY];
  delete process.env[GROQ]; // the meeting_audio fallback must not depend on the machine's env
  await cleanup();
  await db.insert(user).values({
    id: ACTOR,
    name: 'AI Resolve',
    email: 'ai-resolve@example.test',
    emailVerified: true,
  });
  invalidateAiSlots();
});

afterEach(async () => {
  await cleanup();
  invalidateAiSlots();
});

afterAll(() => {
  if (savedMaster === undefined) delete process.env[MASTER];
  else process.env[MASTER] = savedMaster;
  if (savedEnv === undefined) delete process.env[ENVKEY];
  else process.env[ENVKEY] = savedEnv;
  if (savedGroq === undefined) delete process.env[GROQ];
  else process.env[GROQ] = savedGroq;
});

describe('resolveAi', () => {
  it('uses the env config when there are no slots', async () => {
    process.env[ENVKEY] = 'sk-ant-env-key'; // test-only
    const r = await resolveAi('task_draft');
    expect(r).toMatchObject({ source: 'env', slotId: null, adapter: 'anthropic_messages' });
    expect(await aiAvailable('task_draft')).toBe(true);
  });

  it('uses the default slot for every feature', async () => {
    process.env[ENVKEY] = 'sk-ant-env-key'; // test-only
    const d = await slot('default');
    for (const f of FEATURES) {
      const r = await resolveAi(f);
      expect(r).toMatchObject({ source: 'default', slotId: d.id, model: 'model-default' });
      expect(r?.adapter).toBe('openai_chat');
    }
  });

  it('lets a feature slot override the default and applies defaults and ceilings', async () => {
    await slot('default');
    await slot('task_draft', { timeoutMs: 999_999, maxTokens: null });
    const r = await resolveAi('task_draft');
    expect(r).toMatchObject({
      source: 'db',
      model: 'model-task_draft',
      timeoutMs: 60_000,
      maxTokens: 4000,
    });
    expect((await resolveAi('project_draft'))?.source).toBe('default');
  });

  it('skips a disabled slot', async () => {
    await slot('default');
    await slot('task_draft', { enabled: false });
    expect((await resolveAi('task_draft'))?.source).toBe('default');
    const d = await describeSources();
    expect(d.features.find((f) => f.feature === 'task_draft')).toMatchObject({
      active: 'default',
      problem: 'disabled',
    });
  });

  it('allows a keyless ollama slot but not a keyless openai slot', async () => {
    await slot('task_draft', {
      preset: 'ollama',
      apiKey: undefined,
      baseUrl: 'http://localhost:11434/v1',
    });
    await slot('project_draft', { apiKey: undefined });
    expect((await resolveAi('task_draft'))?.apiKey).toBe('');
    expect(await resolveAi('project_draft')).toBeNull();
    const d = await describeSources();
    expect(d.features.find((f) => f.feature === 'project_draft')?.problem).toBe('no_key');
  });

  it('falls back to env when the key cannot be decrypted', async () => {
    process.env[ENVKEY] = 'sk-ant-env-key'; // test-only
    await slot('task_draft');
    process.env[MASTER] = newMaster();
    invalidateAiSlots();
    expect((await resolveAi('task_draft'))?.source).toBe('env');
    const d = await describeSources();
    expect(d.features.find((f) => f.feature === 'task_draft')).toMatchObject({
      active: 'env',
      usable: true,
      problem: 'decrypt_failed',
    });
  });

  it('ignores slots when the master key is not ready', async () => {
    process.env[ENVKEY] = 'sk-ant-env-key'; // test-only
    await slot('default');
    delete process.env[MASTER];
    invalidateAiSlots();
    expect((await resolveAi('meeting_photo'))?.source).toBe('env');
    expect((await describeSources()).masterKeyReady).toBe(false);
  });

  it('returns null and unavailable when nothing is configured', async () => {
    expect(await resolveAi('project_draft')).toBeNull();
    expect(await aiAvailable('project_draft')).toBe(false);
    const d = await describeSources();
    expect(d.env.configured).toBe(false);
    expect(d.features.every((f) => f.active === 'none' && !f.usable)).toBe(true);
  });

  it('describes the env and an active default slot without exposing the key', async () => {
    process.env[ENVKEY] = 'sk-ant-abcd1234'; // test-only
    await slot('default');
    const d = await describeSources();
    expect(d.env).toMatchObject({ configured: true, provider: 'anthropic', keyLast4: '1234' });
    expect(d.features.find((f) => f.feature === 'default')).toMatchObject({
      active: 'db',
      usable: true,
    });
    expect(d.features.find((f) => f.feature === 'task_draft')?.active).toBe('default');
  });

  it('serves from cache until invalidated', async () => {
    await slot('task_draft');
    expect((await resolveAi('task_draft'))?.model).toBe('model-task_draft');
    await slot('task_draft', { model: 'changed' });
    expect((await resolveAi('task_draft'))?.model).toBe('model-task_draft');
    invalidateAiSlots();
    expect((await resolveAi('task_draft'))?.model).toBe('changed');
  });
});
