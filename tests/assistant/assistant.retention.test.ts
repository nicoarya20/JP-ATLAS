import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import { getAiPolicy, updateAiPolicy } from '../../server/ai/ai.policy.repo';
import { purgeExpiredConversations } from '../../server/assistant/assistant.retention';
import {
  assistantRetentionTick,
  startAssistantRetentionScheduler,
  stopAssistantRetentionScheduler,
} from '../../server/assistant/assistant.retention.scheduler';
import { db } from '../../server/db';
import { aiConversation, aiMessage, user } from '../../server/db/schema';
import { aiTurn } from '../../server/db/schema.ai-usage';
import { testUser } from '../support/accounts';

const u = testUser();
const U = u.id as string;
const DAY = 86_400_000;
const NOW = new Date('2026-12-01T10:00:00.000Z');
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);
let originalDays = 0;

beforeAll(async () => {
  await db.insert(user).values(u);
  originalDays = (await getAiPolicy()).assistantRetentionDays;
});
afterAll(async () => {
  await updateAiPolicy({ assistantRetentionDays: originalDays }, U);
  stopAssistantRetentionScheduler();
  await db.delete(user).where(eq(user.id, U)); // cascades conversations, messages, turns
});

async function seed(daysOld: number) {
  const [c] = await db
    .insert(aiConversation)
    .values({ userId: U, title: 'retention', lastMessageAt: ago(daysOld) })
    .returning();
  await db.insert(aiMessage).values({ conversationId: c.id, role: 'user', content: 'halo' });
  const [t] = await db
    .insert(aiTurn)
    .values({ userId: U, feature: 'assistant', conversationId: c.id })
    .returning();
  return { convId: c.id, turnId: t.id };
}

const convExists = async (id: string) =>
  (await db.select().from(aiConversation).where(eq(aiConversation.id, id))).length === 1;
const msgCount = async (id: string) =>
  (await db.select().from(aiMessage).where(eq(aiMessage.conversationId, id))).length;
const turnExists = async (id: string) =>
  (await db.select().from(aiTurn).where(eq(aiTurn.id, id))).length === 1;

describe('purgeExpiredConversations', () => {
  test('deletes old conversations with messages, keeps recent ones and every ai_turn', async () => {
    await updateAiPolicy({ assistantRetentionDays: 30 }, U);
    const old = await seed(45);
    const recent = await seed(5);
    const deleted = await purgeExpiredConversations(NOW);
    expect(deleted).toBeGreaterThanOrEqual(1);
    expect(await convExists(old.convId)).toBe(false);
    expect(await msgCount(old.convId)).toBe(0);
    expect(await convExists(recent.convId)).toBe(true);
    expect(await msgCount(recent.convId)).toBe(1);
    expect(await turnExists(old.turnId)).toBe(true);
    expect(await turnExists(recent.turnId)).toBe(true);
    await db.delete(aiTurn).where(inArray(aiTurn.id, [old.turnId, recent.turnId]));
    await db.delete(aiConversation).where(eq(aiConversation.id, recent.convId));
  });

  test('respects the policy window', async () => {
    const c = await seed(20);
    await updateAiPolicy({ assistantRetentionDays: 30 }, U);
    await purgeExpiredConversations(NOW);
    expect(await convExists(c.convId)).toBe(true);
    await updateAiPolicy({ assistantRetentionDays: 10 }, U);
    await purgeExpiredConversations(NOW);
    expect(await convExists(c.convId)).toBe(false);
    await db.delete(aiTurn).where(eq(aiTurn.id, c.turnId));
  });
});

describe('retention scheduler', () => {
  test('runs once per day across ticks and retries after a failure', async () => {
    stopAssistantRetentionScheduler();
    let calls = 0;
    const purge = async () => {
      calls++;
      return 0;
    };
    expect(await assistantRetentionTick(new Date('2026-12-01T01:00:00Z'), purge)).toBe(true);
    expect(await assistantRetentionTick(new Date('2026-12-01T02:00:00Z'), purge)).toBe(false);
    expect(await assistantRetentionTick(new Date('2026-12-01T23:00:00Z'), purge)).toBe(false);
    expect(calls).toBe(1);
    expect(await assistantRetentionTick(new Date('2026-12-02T00:30:00Z'), purge)).toBe(true);
    expect(calls).toBe(2);
    const failing = async () => {
      throw new Error('boom');
    };
    await assistantRetentionTick(new Date('2026-12-03T00:30:00Z'), failing);
    expect(await assistantRetentionTick(new Date('2026-12-03T01:30:00Z'), purge)).toBe(true);
    expect(calls).toBe(3);
  });

  test('start is idempotent', () => {
    stopAssistantRetentionScheduler();
    const g = globalThis as unknown as { __simplePmAssistantRetention: { timers: unknown[] } };
    startAssistantRetentionScheduler();
    const first = [...g.__simplePmAssistantRetention.timers];
    startAssistantRetentionScheduler();
    expect(first.length).toBe(2);
    expect(g.__simplePmAssistantRetention.timers).toEqual(first);
    stopAssistantRetentionScheduler();
    expect(g.__simplePmAssistantRetention.timers.length).toBe(0);
  });
});
