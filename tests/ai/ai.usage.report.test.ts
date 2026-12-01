import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { aiUsageBadge } from '../../server/ai/ai.usage.badge';
import { parseRange, usageErrors, usageReport } from '../../server/ai/ai.usage.report';
import { db } from '../../server/db';
import { aiModelPrice, aiUsageEvent, user } from '../../server/db/schema';
import { testUser } from '../support/accounts';

const u = testUser();
const MODEL = `rep-model-${crypto.randomUUID().slice(0, 8)}`;
const PRICED = `${MODEL}-priced`;
const row = (over: Partial<typeof aiUsageEvent.$inferInsert> = {}) => ({
  feature: 'task_draft' as const,
  slotRole: 'env' as const,
  adapter: 'openai_chat' as const,
  model: MODEL,
  source: 'feature' as const,
  status: 'ok' as const,
  attempt: 1,
  latencyMs: 10,
  userId: u.id as string,
  ...over,
});

beforeAll(async () => {
  await db.insert(user).values(u);
  await db
    .insert(aiModelPrice)
    .values({ model: PRICED, inputUsdPerMtok: '1', outputUsdPerMtok: '2' });
});
afterEach(async () => {
  await db.delete(aiUsageEvent).where(eq(aiUsageEvent.userId, u.id as string));
});
afterAll(async () => {
  await db.delete(aiModelPrice).where(eq(aiModelPrice.model, PRICED));
  await db.delete(user).where(eq(user.id, u.id as string));
});

describe('parseRange', () => {
  test('accepts Nd within 1..90, else 14', () => {
    expect(parseRange('7d')).toBe(7);
    expect(parseRange('90d')).toBe(90);
    expect(parseRange('0d')).toBe(14);
    expect(parseRange('91d')).toBe(14);
    expect(parseRange('x')).toBe(14);
    expect(parseRange(undefined)).toBe(14);
  });
});

describe('usageReport', () => {
  test('zero-fills the daily series oldest first', async () => {
    const r = await usageReport(7);
    expect(r.daily).toHaveLength(7);
    const dates = r.daily.map((d) => d.date);
    expect([...dates].sort()).toEqual(dates);
    expect(r.range).toBe(7);
  });

  test('counts calls (attempt 1), errors, tokens and cost for this test model', async () => {
    const before = await usageReport(14);
    await db
      .insert(aiUsageEvent)
      .values([
        row({ inputTokens: 100, outputTokens: 50, costUsd: '0.5' }),
        row({ attempt: 2, status: 'error', failureKind: 'timeout', inputTokens: 10 }),
        row({ model: PRICED, inputTokens: 1, outputTokens: 1 }),
      ]);
    const after = await usageReport(14);
    expect(after.today.calls - before.today.calls).toBe(2);
    expect(after.today.errors - before.today.errors).toBe(1);
    expect(after.today.inputTokens - before.today.inputTokens).toBe(111);
    expect(after.month.calls).toBeGreaterThanOrEqual(after.today.calls);
    const m = after.byModel.find((x) => x.model === MODEL);
    expect(m).toMatchObject({ calls: 1, inputTokens: 110, outputTokens: 50, priced: false });
    expect(after.byModel.find((x) => x.model === PRICED)?.priced).toBe(true);
    expect(after.unpricedModels).toContain(MODEL);
    expect(after.unpricedModels).not.toContain(PRICED);
    const today = after.daily[after.daily.length - 1];
    expect(today.calls).toBeGreaterThanOrEqual(2);
    expect(after.byFeature.find((f) => f.feature === 'task_draft')?.calls).toBeGreaterThanOrEqual(
      2,
    );
  });
  test('aborted attempts are not errors but keep their tokens', async () => {
    const before = await usageReport(14);
    await db
      .insert(aiUsageEvent)
      .values(row({ status: 'aborted', inputTokens: 4, outputTokens: 2 }));
    const after = await usageReport(14);
    expect(after.today.errors - before.today.errors).toBe(0);
    expect(after.today.inputTokens - before.today.inputTokens).toBe(4);
  });
});

describe('usageErrors', () => {
  test('pages newest first with a cursor and no duplicates', async () => {
    const t = Date.now();
    await db.insert(aiUsageEvent).values(
      [0, 1, 2].map((i) =>
        row({
          status: 'error',
          failureKind: 'http',
          httpStatus: 500,
          createdAt: new Date(t + 5_000_000 + i * 1000),
        }),
      ),
    );
    const p1 = await usageErrors(undefined, 2);
    expect(p1.items).toHaveLength(2);
    expect(p1.nextCursor).not.toBeNull();
    const p2 = await usageErrors(p1.nextCursor ?? undefined, 2);
    expect(p2.items[0].id).not.toBe(p1.items[0].id);
    expect(p2.items.map((i) => i.id)).not.toContain(p1.items[1].id);
    expect(p1.items[0].createdAt > p1.items[1].createdAt).toBe(true);
    expect(p1.items[0]).toMatchObject({ failureKind: 'http', httpStatus: 500 });
  });
});

describe('aiUsageBadge', () => {
  test('alerts when there are errors today', async () => {
    await db.insert(aiUsageEvent).values(row({ status: 'error', failureKind: 'http' }));
    const b = await aiUsageBadge();
    expect(b?.tone).toBe('alert');
    expect(b?.value).toBeGreaterThan(0);
  });
});
