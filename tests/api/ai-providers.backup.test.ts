import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import Elysia from 'elysia';
import { breakerReport, breakerView, resetBreakers } from '../../server/ai/ai.breaker';
import { AI_FEATURES } from '../../server/ai/ai.features';
import { resetTestRate } from '../../server/ai/ai.provider-test';
import { invalidateAiSlots } from '../../server/ai/ai.resolve';
import { aiProvidersApi } from '../../server/api/ai-providers';
import { aiFailoversApi } from '../../server/api/ai-providers.failovers';
import { aiProvidersTestApi } from '../../server/api/ai-providers.test-call';
import { auth } from '../../server/auth';
import { db } from '../../server/db';
import { aiFailoverEvent, aiProviderSlot, auditLog, user } from '../../server/db/schema';
import * as rolesMod from '../../server/roles';
import { testUser } from '../support/accounts';
import { withPingNonce } from '../support/ai';
import { purgeLedgerForFeatureSlots, purgeUsageForUser } from '../support/ai.ledger-cleanup';

const actorId = `aipb-${crypto.randomUUID().slice(0, 8)}`;
const ctx = { role: 'super-admin' };
const spies = [
  spyOn(auth.api, 'getSession').mockImplementation((async () => ({
    user: { approvalStatus: 'approved', id: actorId, email: `${actorId}@test.local` },
  })) as unknown as typeof auth.api.getSession),
  spyOn(rolesMod, 'resolveUserRole').mockImplementation(async () => ctx.role as 'member'),
];
const app = new Elysia({ prefix: '/api' })
  .use(aiFailoversApi)
  .use(aiProvidersApi)
  .use(aiProvidersTestApi);
const TURN = `aipb-turn-${actorId}`;
const prevMaster = process.env.SIMPLE_PM_AI_MASTER_KEY;
const realFetch = globalThis.fetch;
const form = {
  preset: 'openai',
  adapter: 'openai_chat',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-test',
  apiKey: 'sk-test-backup-key-123456', // test-only
  enabled: true,
};
const okAnswer = {
  choices: [
    {
      finish_reason: 'tool_calls',
      message: {
        tool_calls: [{ function: { name: 'ping', arguments: '{"ok":true,"word":"__NONCE__"}' } }],
      },
    },
  ],
  usage: { prompt_tokens: 1, completion_tokens: 1 },
};

// biome-ignore lint/suspicious/noExplicitAny: the response bodies differ per endpoint
type Any = any;
async function call(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: Any }> {
  const res = await app.handle(
    new Request(`http://localhost/api/ai-providers${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

beforeAll(async () => {
  await db.insert(user).values(
    testUser({
      id: actorId,
      name: actorId,
      email: `${actorId}@test.local`,
      emailVerified: false,
      role: 'admin',
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  );
});

beforeEach(async () => {
  process.env.SIMPLE_PM_AI_MASTER_KEY = Buffer.from(
    crypto.getRandomValues(new Uint8Array(32)),
  ).toString('base64');
  ctx.role = 'super-admin';
  await purgeLedgerForFeatureSlots(AI_FEATURES);
  await db.delete(aiProviderSlot).where(inArray(aiProviderSlot.feature, [...AI_FEATURES]));
  await db.delete(aiFailoverEvent).where(eq(aiFailoverEvent.turnId, TURN));
  resetBreakers();
  resetTestRate();
  invalidateAiSlots();
  globalThis.fetch = (async (input: unknown, init?: { body?: unknown }) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith('http://localhost/api')) return realFetch(input as never, init as never);
    return new Response(withPingNonce(JSON.stringify(okAnswer), init?.body), { status: 200 });
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

afterAll(async () => {
  await purgeUsageForUser(actorId);
  await purgeLedgerForFeatureSlots(AI_FEATURES);
  await db.delete(aiProviderSlot).where(inArray(aiProviderSlot.feature, [...AI_FEATURES]));
  await db.delete(aiFailoverEvent).where(eq(aiFailoverEvent.turnId, TURN));
  await db.delete(auditLog).where(eq(auditLog.actorId, actorId));
  await db.delete(user).where(eq(user.id, actorId));
  if (prevMaster === undefined) delete process.env.SIMPLE_PM_AI_MASTER_KEY;
  else process.env.SIMPLE_PM_AI_MASTER_KEY = prevMaster;
  for (const s of spies) s.mockRestore();
  resetBreakers();
  invalidateAiSlots();
});

const row = async (feature: string) =>
  (await call('GET', '/')).body.features.find((f: Any) => f.feature === feature);

describe('backup slot role', () => {
  test('PUT ?role=backup stores a separate slot and the overview shows both with breaker state', async () => {
    const primary = await call('PUT', '/task_draft', { ...form, model: 'm-primary' });
    const backup = await call('PUT', '/task_draft?role=backup', { ...form, model: 'm-backup' });
    expect(primary.status).toBe(200);
    expect(backup.status).toBe(200);
    expect(backup.body.id).not.toBe(primary.body.id);
    expect(JSON.stringify(backup.body)).not.toContain(form.apiKey);

    const r = await row('task_draft');
    expect(r.slot.model).toBe('m-primary');
    expect(r.backup.model).toBe('m-backup');
    expect(r.breaker).toEqual({
      primary: { state: 'closed', failures: 0, openUntil: null, hard: null },
      backup: { state: 'closed', failures: 0, openUntil: null, hard: null },
    });
  });

  test('a feature without slots has null backup and null breakers', async () => {
    const r = await row('assistant');
    expect(r.backup).toBeNull();
    expect(r.breaker).toEqual({ primary: null, backup: null });
  });

  test('saving clears a red backup breaker; DELETE ?role=backup keeps the primary', async () => {
    await call('PUT', '/task_draft', form);
    const backup = await call('PUT', '/task_draft?role=backup', form);
    breakerReport(backup.body.id, { ok: false, kind: 'auth' });
    expect((await row('task_draft')).breaker.backup.hard).toBe('auth');
    await call('PUT', '/task_draft?role=backup', { ...form, model: 'm2' });
    expect(breakerView(backup.body.id).hard).toBeNull();

    breakerReport(backup.body.id, { ok: false, kind: 'auth' });
    const del = await call('DELETE', '/task_draft?role=backup');
    expect(del.body).toEqual({ ok: true });
    expect(breakerView(backup.body.id).hard).toBeNull();
    const r = await row('task_draft');
    expect(r.backup).toBeNull();
    expect(r.slot).not.toBeNull();
    expect((await call('DELETE', '/task_draft?role=backup')).status).toBe(404);
  });

  test('rejects an unknown role with a 4xx', async () => {
    const res = await call('PUT', '/task_draft?role=spare', form);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });

  test('a successful provider test with role=backup clears that slot breaker', async () => {
    const backup = await call('PUT', '/task_draft?role=backup', form);
    breakerReport(backup.body.id, { ok: false, kind: 'not_found' });
    const res = await call('POST', '/task_draft/test?role=backup');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(breakerView(backup.body.id).hard).toBeNull();
    const saved = await row('task_draft');
    expect(saved.backup.lastTestOk).toBe(true);
  });
});

const MAX_PAGES = 10_000;

describe('GET /api/ai-providers/failovers', () => {
  const insert = async (n: number) => {
    // In the future so these rows are the newest even when other suites left events behind.
    const base = Date.now() + 86_400_000;
    // Equal timestamps for the first two rows exercise the id tiebreak of the keyset.
    await db.insert(aiFailoverEvent).values(
      Array.from({ length: n }, (_, i) => ({
        id: `aipb-${actorId}-${String(i).padStart(2, '0')}`,
        createdAt: new Date(base + Math.floor(i / 2) * 1000),
        feature: 'task_draft' as const,
        turnId: TURN,
        failureKind: 'timeout',
        httpStatus: i % 2 ? 504 : null,
        outcome: (i % 2 ? 'exhausted' : 'recovered') as 'recovered' | 'exhausted',
      })),
    );
  };

  test('pages newest first without gaps or repeats and ends with a null cursor', async () => {
    await insert(5);
    const seen: string[] = [];
    let cursor: string | null = null;
    // The table is shared with other suites, so walk until the end instead of a fixed page count.
    for (let guard = 0; guard < MAX_PAGES; guard++) {
      const q: string = `?limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
      const res = await call('GET', `/failovers${q}`);
      expect(res.status).toBe(200);
      for (const it of res.body.items) if (it.turnId === TURN) seen.push(it.id);
      cursor = res.body.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toHaveLength(5);
    expect(new Set(seen).size).toBe(5);
    expect(seen).toEqual([...seen].sort().reverse());
    expect(cursor).toBeNull();
  });

  test('items carry the documented fields', async () => {
    await insert(1);
    const res = await call('GET', '/failovers?limit=100');
    const item = res.body.items.find((i: Any) => i.turnId === TURN);
    expect(item).toMatchObject({
      feature: 'task_draft',
      featureLabel: 'Draf tugas',
      failureKind: 'timeout',
      httpStatus: null,
      outcome: 'recovered',
      fromSlotId: null,
      toSlotId: null,
    });
    expect(typeof item.createdAt).toBe('string');
  });

  test('invalid cursor is 400, limit above 100 is rejected, non super-admin is 403', async () => {
    const bad = await call('GET', '/failovers?cursor=not-a-cursor');
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('INVALID_CURSOR');
    expect((await call('GET', '/failovers?limit=101')).status).toBeGreaterThanOrEqual(400);
    ctx.role = 'member';
    expect((await call('GET', '/failovers')).status).toBe(403);
  });
});
