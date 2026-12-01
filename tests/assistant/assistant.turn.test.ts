import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { type AiPolicy, getAiPolicy, updateAiPolicy } from '../../server/ai/ai.policy.repo';
import { AiQuotaError } from '../../server/ai/ai.quota';
import {
  admitTurn,
  assistantUsage,
  attachTurnConversation,
  finishTurn,
} from '../../server/assistant/assistant.turn';
import { db } from '../../server/db';
import { aiPolicy, aiTurn, user } from '../../server/db/schema';
import { testUser } from '../support/accounts';

const u1 = testUser();
const u2 = testUser();
const LIMIT = 4; // test-only
let saved: AiPolicy;

const turnsOf = (id: string) => db.select().from(aiTurn).where(eq(aiTurn.userId, id));

beforeAll(async () => {
  saved = await getAiPolicy();
  await db.insert(user).values([u1, u2]);
  await updateAiPolicy({ assistantDailyMessages: { member: LIMIT } }, u1.id as string);
});
afterEach(async () => {
  await db.delete(aiTurn).where(eq(aiTurn.userId, u1.id as string));
  await db.delete(aiTurn).where(eq(aiTurn.userId, u2.id as string));
});
afterAll(async () => {
  await db.delete(user).where(eq(user.id, u1.id as string));
  await db.delete(user).where(eq(user.id, u2.id as string));
  await db
    .update(aiPolicy)
    .set({ assistantDailyMessages: saved.assistantDailyMessages })
    .where(eq(aiPolicy.id, 'singleton'));
});

describe('admitTurn', () => {
  test('concurrent admissions are exact: N admitted, the rest rejected', async () => {
    const extra = 5; // test-only
    const res = await Promise.allSettled(
      Array.from({ length: LIMIT + extra }, () => admitTurn(u1.id as string, 'member')),
    );
    const ok = res.filter((r) => r.status === 'fulfilled');
    const rejected = res.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(ok.length).toBe(LIMIT);
    expect(rejected.length).toBe(extra);
    expect(rejected.every((r) => r.reason instanceof AiQuotaError)).toBe(true);
    expect((await turnsOf(u1.id as string)).length).toBe(LIMIT);
  });

  test('over the limit throws AI_QUOTA_EXCEEDED with a future resetAt', async () => {
    for (let i = 0; i < LIMIT; i++) await admitTurn(u1.id as string, 'member');
    const err = await admitTurn(u1.id as string, 'member').catch((e) => e);
    expect(err).toBeInstanceOf(AiQuotaError);
    expect(err.code).toBe('AI_QUOTA_EXCEEDED');
    expect(err.resetAt.getTime()).toBeGreaterThan(Date.now());
  });

  test('limits are per user', async () => {
    for (let i = 0; i < LIMIT; i++) await admitTurn(u1.id as string, 'member');
    const r = await admitTurn(u2.id as string, 'member');
    expect(r.turnId).toBeTruthy();
  });

  test('inserts an admitted row and reports used', async () => {
    const r = await admitTurn(u1.id as string, 'member');
    expect(r.limit).toBe(LIMIT);
    expect(r.used).toBe(1);
    const [row] = await turnsOf(u1.id as string);
    expect(row?.status).toBe('admitted');
    expect(row?.feature).toBe('assistant');
  });
});

describe('finishTurn and usage', () => {
  test('ok, error and aborted map onto the allowed ai_turn statuses', async () => {
    const a = await admitTurn(u1.id as string, 'member');
    const b = await admitTurn(u1.id as string, 'member');
    const c = await admitTurn(u1.id as string, 'member');
    await finishTurn(a.turnId, 'ok');
    await finishTurn(b.turnId, 'error');
    await finishTurn(c.turnId, 'aborted');
    const rows = Object.fromEntries((await turnsOf(u1.id as string)).map((r) => [r.id, r.status]));
    expect(rows[a.turnId]).toBe('ok');
    expect(rows[b.turnId]).toBe('error');
    expect(rows[c.turnId]).toBe('error');
  });

  test('attachTurnConversation stores the conversation id', async () => {
    const a = await admitTurn(u1.id as string, 'member');
    await attachTurnConversation(a.turnId, 'conv-x');
    const [row] = await turnsOf(u1.id as string);
    expect(row?.conversationId).toBe('conv-x');
  });

  test('assistantUsage reports limit, used and resetAt', async () => {
    await admitTurn(u1.id as string, 'member');
    await admitTurn(u1.id as string, 'member');
    const u = await assistantUsage(u1.id as string, 'member');
    expect(u.limit).toBe(LIMIT);
    expect(u.used).toBe(2);
    expect(u.resetAt.getTime()).toBeGreaterThan(Date.now());
  });
});
