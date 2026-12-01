import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import { resolveChain } from '../../server/ai/ai.chain';
import { AI_FEATURES } from '../../server/ai/ai.features';
import { invalidateAiSlots, resolveAi } from '../../server/ai/ai.resolve';
import { upsertSlot } from '../../server/ai/ai.slots.repo';
import { db } from '../../server/db';
import { aiProviderSlot, user } from '../../server/db/schema';

const MASTER = 'SIMPLE_PM_AI_MASTER_KEY';
const ENVKEY = 'SIMPLE_PM_AI';
const ACTOR = 'ai-chain-test-actor';
const savedMaster = process.env[MASTER];
const savedEnv = process.env[ENVKEY];

const slot = (feature: (typeof AI_FEATURES)[number], role: 'primary' | 'backup', over = {}) =>
  upsertSlot(
    {
      feature,
      role,
      adapter: 'openai_chat',
      preset: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      model: `m-${feature}-${role}`,
      apiKey: `sk-test-${feature}-${role}`, // test-only
      ...over,
    },
    ACTOR,
  );
const models = async () => (await resolveChain('task_draft')).map((c) => c.cfg.model);

async function cleanup() {
  await db.delete(aiProviderSlot).where(inArray(aiProviderSlot.feature, [...AI_FEATURES]));
  await db.delete(user).where(eq(user.id, ACTOR));
}

beforeEach(async () => {
  process.env[MASTER] = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
  delete process.env[ENVKEY];
  await cleanup();
  await db
    .insert(user)
    .values({ id: ACTOR, name: 'Chain', email: 'ai-chain@example.test', emailVerified: true });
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
});

describe('resolveChain', () => {
  it('is empty when nothing is configured', async () => {
    expect(await resolveChain('task_draft')).toEqual([]);
  });

  it('orders feature primary, default primary, feature backup, default backup', async () => {
    await slot('default', 'backup');
    await slot('task_draft', 'backup');
    await slot('default', 'primary');
    await slot('task_draft', 'primary');
    const chain = await resolveChain('task_draft');
    expect(chain.map((c) => c.cfg.model)).toEqual([
      'm-task_draft-primary',
      'm-default-primary',
      'm-task_draft-backup',
      'm-default-backup',
    ]);
    expect(chain.map((c) => c.slotRole)).toEqual(['primary', 'primary', 'backup', 'backup']);
    expect(chain[1]?.cfg.source).toBe('default');
  });

  it('uses env in the default-primary position and tags it env', async () => {
    process.env[ENVKEY] = 'sk-ant-env-key'; // test-only
    await slot('task_draft', 'backup');
    const chain = await resolveChain('task_draft');
    expect(chain.map((c) => c.slotRole)).toEqual(['env', 'backup']);
    expect(chain[0]?.cfg.slotId).toBeNull();
  });

  it('skips disabled and keyless slots and drops duplicates', async () => {
    await slot('task_draft', 'primary', { enabled: false });
    await slot('task_draft', 'backup', { apiKey: undefined });
    await slot('default', 'backup');
    expect(await models()).toEqual(['m-default-backup']);
    const ids = (await resolveChain('task_draft')).map((c) => c.cfg.slotId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('puts a backup first-class when the feature has only a default backup and keeps resolveAi unchanged', async () => {
    const p = await slot('task_draft', 'primary');
    await slot('task_draft', 'backup');
    const r = await resolveAi('task_draft');
    expect(r?.slotId).toBe(p.id);
    expect((await resolveChain('task_draft'))[0]?.cfg.slotId).toBe(p.id);
  });
});
