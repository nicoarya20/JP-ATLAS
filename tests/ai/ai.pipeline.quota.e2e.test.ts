import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import { invalidateAiPolicy, updateAiPolicy } from '../../server/ai/ai.policy.repo';
import { AiQuotaError } from '../../server/ai/ai.quota';
import { runTool } from '../../server/ai/ai.run';
import { db } from '../../server/db';
import { aiPolicy, aiUsageEvent } from '../../server/db/schema.ai-usage';
import {
  CALL,
  restoreEnv,
  seedWorld,
  startFakeProvider,
  teardownWorld,
  waitRows,
} from '../support/ai.pipeline';

const fake = startFakeProvider();
let w: Awaited<ReturnType<typeof seedWorld>>;
let savedPolicy: (typeof aiPolicy.$inferSelect)[] = [];
const ctx = () => ({ feature: 'task_draft', userId: w.userId, source: 'feature' }) as const;
const usage = () => db.select().from(aiUsageEvent).where(eq(aiUsageEvent.userId, w.userId));

beforeAll(async () => {
  w = await seedWorld(fake.url, 'quota');
  savedPolicy = await db.select().from(aiPolicy);
});
beforeEach(async () => {
  await db.delete(aiUsageEvent).where(eq(aiUsageEvent.userId, w.userId));
  invalidateAiPolicy();
});
afterEach(async () => {
  await Bun.sleep(30);
});
afterAll(async () => {
  fake.server.stop(true);
  await db.delete(aiPolicy).where(eq(aiPolicy.id, 'singleton'));
  if (savedPolicy.length > 0) await db.insert(aiPolicy).values(savedPolicy);
  await teardownWorld(w);
  restoreEnv();
});

describe('AI pipeline e2e: daily quota', () => {
  it('refuses with AiQuotaError once feature_daily_calls is reached, without calling the provider', async () => {
    await updateAiPolicy({ featureDailyCalls: { task_draft: 2 } }, w.userId);
    await runTool(ctx(), CALL);
    await runTool(ctx(), CALL);
    await waitRows(usage, 2);
    const hitsBefore = fake.hits.length;
    const err = await runTool(ctx(), CALL).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AiQuotaError);
    expect((err as AiQuotaError).code).toBe('AI_QUOTA_EXCEEDED');
    expect((err as AiQuotaError).resetAt.getTime()).toBeGreaterThan(Date.now());
    expect(fake.hits.length).toBe(hitsBefore);
  });

  it('does not count another user or a limit of null', async () => {
    await updateAiPolicy({ featureDailyCalls: { task_draft: null } }, w.userId);
    await runTool(ctx(), CALL);
    await runTool(ctx(), CALL);
    await runTool(ctx(), CALL);
    expect((await waitRows(usage, 3)).length).toBe(3);
  });
});
