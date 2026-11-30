import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import { decryptKey } from '../../server/ai/ai.crypto';
import {
  deleteSlot,
  getSlot,
  listSlots,
  recordTest,
  upsertSlot,
} from '../../server/ai/ai.slots.repo';
import { db } from '../../server/db';
import { aiProviderSlot, user } from '../../server/db/schema';

const ENV = 'SIMPLE_PM_AI_MASTER_KEY';
const saved = process.env[ENV];
const ACTOR = 'ai-slots-test-actor';
const FEATURES = ['task_draft', 'project_draft'] as const;
const PLAIN = 'sk-test-plain-key-1234';

const base = {
  feature: 'task_draft' as const,
  adapter: 'openai_chat' as const,
  preset: 'openai' as const,
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-test',
};

async function cleanup() {
  await db.delete(aiProviderSlot).where(inArray(aiProviderSlot.feature, [...FEATURES]));
  await db.delete(user).where(eq(user.id, ACTOR));
}

beforeEach(async () => {
  process.env[ENV] = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
  await cleanup();
  await db
    .insert(user)
    .values({
      id: ACTOR,
      name: 'AI Slots Test',
      email: 'ai-slots-test@example.test',
      emailVerified: true,
    });
});

afterEach(async () => {
  await cleanup();
  if (saved === undefined) delete process.env[ENV];
  else process.env[ENV] = saved;
});

describe('ai.slots.repo', () => {
  it('creates a slot with an encrypted key and no plaintext', async () => {
    const row = await upsertSlot({ ...base, apiKey: PLAIN }, ACTOR);
    expect(row.role).toBe('primary');
    expect(row.keyLast4).toBe('1234');
    expect(row.updatedBy).toBe(ACTOR);
    expect(JSON.stringify(row)).not.toContain(PLAIN);
    expect(await decryptKey(row)).toBe(PLAIN);
    expect((await getSlot('task_draft'))?.id).toBe(row.id);
  });

  it('keeps the ciphertext when a later upsert has no key', async () => {
    const first = await upsertSlot({ ...base, apiKey: PLAIN }, ACTOR);
    const second = await upsertSlot({ ...base, model: 'gpt-other' }, ACTOR);
    expect(second.id).toBe(first.id);
    expect(second.model).toBe('gpt-other');
    expect(second.keyCiphertext).toBe(first.keyCiphertext);
    expect(second.keyIv).toBe(first.keyIv);
    expect(await decryptKey(second)).toBe(PLAIN);
  });

  it('clears the key fields with clearKey', async () => {
    await upsertSlot({ ...base, apiKey: PLAIN }, ACTOR);
    const row = await upsertSlot({ ...base, clearKey: true }, ACTOR);
    expect(row.keyCiphertext).toBeNull();
    expect(row.keyIv).toBeNull();
    expect(row.keyLast4).toBeNull();
  });

  it('keeps one row per feature and role', async () => {
    await upsertSlot(base, ACTOR);
    await upsertSlot({ ...base, model: 'again' }, ACTOR);
    await upsertSlot({ ...base, role: 'backup' }, ACTOR);
    const rows = (await listSlots()).filter((r) => r.feature === 'task_draft');
    expect(rows.map((r) => r.role).sort()).toEqual(['backup', 'primary']);
    const duplicate = async () => {
      await db
        .insert(aiProviderSlot)
        .values({ id: crypto.randomUUID(), feature: 'task_draft', role: 'primary', ...pick(base) });
    };
    await expect(duplicate()).rejects.toThrow();
  });

  it('deletes a slot', async () => {
    await upsertSlot(base, ACTOR);
    expect(await deleteSlot('task_draft')).toBe(true);
    expect(await getSlot('task_draft')).toBeNull();
    expect(await deleteSlot('task_draft')).toBe(false);
  });

  it('records a test result', async () => {
    const row = await upsertSlot(base, ACTOR);
    await recordTest(row.id, { ok: false, reason: 'timeout' });
    const after = await getSlot('task_draft');
    expect(after?.lastTestOk).toBe(false);
    expect(after?.lastTestReason).toBe('timeout');
    expect(after?.lastTestedAt).toBeInstanceOf(Date);
  });

  it('refuses to store a key when the master key is missing', async () => {
    delete process.env[ENV];
    await expect(upsertSlot({ ...base, apiKey: PLAIN }, ACTOR)).rejects.toThrow(ENV);
    expect(await getSlot('task_draft')).toBeNull();
  });
});

function pick(b: typeof base) {
  return { adapter: b.adapter, preset: b.preset, baseUrl: b.baseUrl, model: b.model };
}
