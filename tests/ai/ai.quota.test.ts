import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { admitCall, AiQuotaError, dayWindowIn, quotaDayWindow } from '../../server/ai/ai.quota';
import { getAiPolicy, updateAiPolicy, type AiPolicy } from '../../server/ai/ai.policy.repo';
import { db } from '../../server/db';
import { aiPolicy, aiUsageEvent, user } from '../../server/db/schema';
import { setTeamTimeZone } from '../../server/metrics/team-zone';
import { testUser } from '../support/accounts';

const u1 = testUser();
const u2 = testUser();
let saved: AiPolicy;
const base = {
  slotRole: 'env',
  adapter: 'openai_chat',
  model: 'quota-test-model',
  latencyMs: 5,
} as const;

async function addEvent(userId: string, over: Partial<typeof aiUsageEvent.$inferInsert> = {}) {
  await db.insert(aiUsageEvent).values({
    ...base,
    feature: 'task_draft',
    source: 'feature',
    status: 'ok',
    attempt: 1,
    userId,
    ...over,
  });
}

beforeAll(async () => {
  saved = await getAiPolicy();
  await db.insert(user).values([u1, u2]);
});
afterEach(async () => {
  setTeamTimeZone(null);
  await db.delete(aiUsageEvent).where(eq(aiUsageEvent.userId, u1.id as string));
  await db.delete(aiUsageEvent).where(eq(aiUsageEvent.userId, u2.id as string));
  await updateAiPolicy({ featureDailyCalls: {}, globalDailyTokenCap: null }, u1.id as string, {
    replace: true,
  });
});
afterAll(async () => {
  await db.delete(user).where(eq(user.id, u1.id as string));
  await db.delete(user).where(eq(user.id, u2.id as string));
  await db
    .update(aiPolicy)
    .set({
      featureDailyCalls: saved.featureDailyCalls,
      globalDailyTokenCap: saved.globalDailyTokenCap,
    })
    .where(eq(aiPolicy.id, 'singleton'));
});

const ctx = (userId: string | null, over = {}) =>
  ({ feature: 'task_draft', userId, source: 'feature', ...over }) as const;

describe('day window', () => {
  test('WIB, WITA and WIT midnights and resetAt = next local midnight', () => {
    const now = new Date('2026-03-10T17:30:00Z'); // 00:30 WIB 11th, 01:30 WITA 11th, 02:30 WIT 11th
    const wib = dayWindowIn('Asia/Jakarta', now);
    expect(wib.start.toISOString()).toBe('2026-03-10T17:00:00.000Z');
    expect(wib.resetAt.toISOString()).toBe('2026-03-11T17:00:00.000Z');
    const wita = dayWindowIn('Asia/Makassar', now);
    expect(wita.start.toISOString()).toBe('2026-03-10T16:00:00.000Z');
    expect(wita.resetAt.toISOString()).toBe('2026-03-11T16:00:00.000Z');
    const wit = dayWindowIn('Asia/Jayapura', now);
    expect(wit.start.toISOString()).toBe('2026-03-10T15:00:00.000Z');
  });

  test('just before local midnight still belongs to the old day', () => {
    const w = dayWindowIn('Asia/Makassar', new Date('2026-03-10T15:59:59Z'));
    expect(w.start.toISOString()).toBe('2026-03-09T16:00:00.000Z');
    expect(w.resetAt.toISOString()).toBe('2026-03-10T16:00:00.000Z');
  });

  test('quotaDayWindow follows the team zone', async () => {
    setTeamTimeZone('Asia/Jayapura');
    const w = await quotaDayWindow(new Date('2026-03-10T10:00:00Z'));
    expect(w.start.toISOString()).toBe('2026-03-09T15:00:00.000Z');
    expect(w.resetAt.getTime() - w.start.getTime()).toBe(86_400_000);
  });
});

describe('admitCall', () => {
  test('no limits set = always admitted', async () => {
    for (let i = 0; i < 3; i++) await addEvent(u1.id as string);
    await expect(admitCall(ctx(u1.id as string))).resolves.toBeUndefined();
  });

  test('per-user per-feature limit refuses with resetAt at next midnight', async () => {
    await updateAiPolicy({ featureDailyCalls: { task_draft: 2 } }, u1.id as string);
    await addEvent(u1.id as string);
    await expect(admitCall(ctx(u1.id as string))).resolves.toBeUndefined();
    await addEvent(u1.id as string);
    const err = await admitCall(ctx(u1.id as string)).catch((e) => e);
    expect(err).toBeInstanceOf(AiQuotaError);
    expect((err as AiQuotaError).resetAt.getTime()).toBe(
      (await quotaDayWindow()).resetAt.getTime(),
    );
    // another user and another feature are unaffected
    await expect(admitCall(ctx(u2.id as string))).resolves.toBeUndefined();
    await expect(
      admitCall(ctx(u1.id as string, { feature: 'project_draft' })),
    ).resolves.toBeUndefined();
  });

  test('failover attempts and assistant source do not count; null limit = off', async () => {
    await updateAiPolicy(
      { featureDailyCalls: { task_draft: 1, project_draft: null } },
      u1.id as string,
    );
    await addEvent(u1.id as string, { attempt: 2 });
    await addEvent(u1.id as string, { source: 'assistant' });
    await expect(admitCall(ctx(u1.id as string))).resolves.toBeUndefined();
    await addEvent(u1.id as string, { feature: 'project_draft' });
    await expect(
      admitCall(ctx(u1.id as string, { feature: 'project_draft' })),
    ).resolves.toBeUndefined();
  });

  test('global token cap counts every source and refuses', async () => {
    await updateAiPolicy({ globalDailyTokenCap: 1 << 30 }, u1.id as string);
    await expect(admitCall(ctx(u1.id as string))).resolves.toBeUndefined();
    await addEvent(u1.id as string, { source: 'assistant', inputTokens: 600, outputTokens: 400 });
    // set the cap to exactly the current total so the next call is refused
    const { sql } = await import('drizzle-orm');
    const [r] = await db
      .select({
        t: sql<number>`coalesce(sum(coalesce(input_tokens,0)+coalesce(output_tokens,0)),0)::float8`,
      })
      .from(aiUsageEvent)
      .where(sql`created_at >= ${(await quotaDayWindow()).start.toISOString()}::timestamptz`);
    await updateAiPolicy({ globalDailyTokenCap: r?.t ?? 0 }, u1.id as string);
    await expect(
      admitCall(ctx(u2.id as string, { source: 'assistant', feature: 'assistant' })),
    ).rejects.toBeInstanceOf(AiQuotaError);
    await updateAiPolicy({ globalDailyTokenCap: (r?.t ?? 0) + 1 }, u1.id as string);
    await expect(admitCall(ctx(u2.id as string))).resolves.toBeUndefined();
  });
});
