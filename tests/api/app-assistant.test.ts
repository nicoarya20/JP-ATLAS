import { afterAll, afterEach, beforeAll, describe, expect, spyOn, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import * as policyMod from '../../server/ai/ai.policy.repo';
import * as resolveMod from '../../server/ai/ai.resolve';
import { api } from '../../server/api';
import { createConversation } from '../../server/assistant/assistant.conversations.repo';
import { ASSISTANT_MAX_TEXT } from '../../server/assistant/assistant.dto';
import { auth } from '../../server/auth';
import { db } from '../../server/db';
import { aiConversation, aiTurn, user } from '../../server/db/schema';
import * as rolesMod from '../../server/roles';
import { testUser } from '../support/accounts';

type Actor = { id: string; email: string } | null;
const ctx: { actor: Actor; limit: number; available: boolean } = {
  actor: null,
  limit: 5,
  available: true,
};
const spies = [
  spyOn(auth.api, 'getSession').mockImplementation((async () =>
    ctx.actor
      ? { user: { approvalStatus: 'approved', ...ctx.actor } }
      : null) as unknown as typeof auth.api.getSession),
  spyOn(rolesMod, 'resolveUserRole').mockImplementation(async () => 'member'),
  spyOn(resolveMod, 'aiAvailable').mockImplementation(async () => ctx.available),
  spyOn(policyMod, 'assistantDailyLimit').mockImplementation(async () => ctx.limit),
];

const rowA = testUser();
const rowB = testUser();
const A = { id: rowA.id as string, email: rowA.email as string };
const B = { id: rowB.id as string, email: rowB.email as string };
let bConversation = '';

async function call(method: string, path: string, body?: unknown) {
  const res = await api.handle(
    new Request(`http://localhost/api/app/assistant${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  const raw = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    // An SSE body is not JSON; the caller reads `raw`.
  }
  return { status: res.status, res, raw, json };
}

beforeAll(async () => {
  await db.insert(user).values([rowA, rowB]);
  bConversation = (await createConversation(B.id, 'milik B')).id;
});

afterEach(() => {
  ctx.actor = A;
  ctx.limit = 5;
  ctx.available = true;
});

afterAll(async () => {
  for (const s of spies) s.mockRestore();
  // Cascade removes conversations, messages and turns.
  await db.delete(user).where(eq(user.id, A.id));
  await db.delete(user).where(eq(user.id, B.id));
});

describe('session gate', () => {
  test('answers 401 without a session on every route', async () => {
    ctx.actor = null;
    for (const [m, p, b] of [
      ['GET', '/status'],
      ['GET', '/conversations'],
      ['GET', '/conversations/x/messages'],
      ['DELETE', '/conversations/x'],
      ['POST', '/messages', { text: 'halo' }],
    ] as const) {
      const r = await call(m, p, b);
      expect(r.status).toBe(401);
    }
  });
});

describe('GET /status', () => {
  test('returns enabled, limit, used and resetAt', async () => {
    ctx.actor = A;
    ctx.limit = 7;
    const r = await call('GET', '/status');
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ enabled: true, limit: 7, used: 0 });
    expect(Number.isNaN(Date.parse(r.json?.resetAt as string))).toBe(false);
  });

  test('reports enabled=false when no provider resolves', async () => {
    ctx.available = false;
    const r = await call('GET', '/status');
    expect(r.json?.enabled).toBe(false);
  });
});

describe("another user's conversation", () => {
  test('messages, delete and post all answer 404 NOT_FOUND', async () => {
    const msgs = await call('GET', `/conversations/${bConversation}/messages`);
    expect(msgs.status).toBe(404);
    expect(msgs.json?.code).toBe('NOT_FOUND');

    const del = await call('DELETE', `/conversations/${bConversation}`);
    expect(del.status).toBe(404);
    expect(del.json?.code).toBe('NOT_FOUND');

    const post = await call('POST', '/messages', { conversationId: bConversation, text: 'halo' });
    expect(post.status).toBe(404);
    expect(post.json?.code).toBe('NOT_FOUND');
    expect(post.res.headers.get('content-type')).not.toContain('text/event-stream');

    // The conversation survived the foreign delete and no turn was admitted.
    const rows = await db
      .select({ id: aiConversation.id })
      .from(aiConversation)
      .where(eq(aiConversation.id, bConversation));
    expect(rows).toHaveLength(1);
    const turns = await db.select().from(aiTurn).where(eq(aiTurn.userId, A.id));
    expect(turns).toHaveLength(0);
  });

  test('the owner can list and read their own conversation', async () => {
    ctx.actor = B;
    const list = await call('GET', '/conversations');
    expect(list.status).toBe(200);
    expect(((list.json?.items ?? []) as { id: string }[]).map((c) => c.id)).toContain(
      bConversation,
    );
    const msgs = await call('GET', `/conversations/${bConversation}/messages`);
    expect(msgs.status).toBe(200);
    expect(msgs.json?.items).toEqual([]);
  });
});

describe('POST /messages before the stream', () => {
  test('role limit reached answers 403 AI_QUOTA_EXCEEDED with resetAt and no stream', async () => {
    ctx.limit = 1;
    await db.insert(aiTurn).values({ userId: A.id, feature: 'assistant', status: 'ok' });
    const r = await call('POST', '/messages', { text: 'halo' });
    expect(r.status).toBe(403);
    expect(r.res.headers.get('content-type')).toContain('application/json');
    expect(r.json?.code).toBe('AI_QUOTA_EXCEEDED');
    expect(Number.isNaN(Date.parse(r.json?.resetAt as string))).toBe(false);
    const turns = await db.select().from(aiTurn).where(eq(aiTurn.userId, A.id));
    expect(turns).toHaveLength(1);
  });

  test('no provider answers 503 AI_DISABLED before admitting a turn', async () => {
    ctx.available = false;
    const r = await call('POST', '/messages', { text: 'halo' });
    expect(r.status).toBe(503);
    expect(r.json?.code).toBe('AI_DISABLED');
  });

  test('text over the limit and empty text answer a JSON 4xx', async () => {
    for (const text of ['x'.repeat(ASSISTANT_MAX_TEXT + 1), '']) {
      const r = await call('POST', '/messages', { text });
      expect(r.status).toBeGreaterThanOrEqual(400);
      expect(r.status).toBeLessThan(500);
      expect(r.res.headers.get('content-type')).toContain('application/json');
    }
    const missing = await call('POST', '/messages', {});
    expect(missing.status).toBeGreaterThanOrEqual(400);
  });
});
