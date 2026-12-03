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
import { AI_FEATURES } from '../../server/ai/ai.features';
import { resetTestRate } from '../../server/ai/ai.provider-test';
import { aiProvidersApi } from '../../server/api/ai-providers';
import { aiProvidersTestApi } from '../../server/api/ai-providers.test-call';
import { auth } from '../../server/auth';
import { db } from '../../server/db';
import { aiProviderSlot, auditLog, user } from '../../server/db/schema';
import * as rolesMod from '../../server/roles';
import { testUser } from '../support/accounts';
import { withPingNonce } from '../support/ai';
import { purgeLedgerForFeatureSlots, purgeUsageForUser } from '../support/ai.ledger-cleanup';

const actorId = `aipt-${crypto.randomUUID().slice(0, 8)}`;
const spies = [
  spyOn(auth.api, 'getSession').mockImplementation((async () => ({
    user: { approvalStatus: 'approved', id: actorId, email: `${actorId}@test.local` },
  })) as unknown as typeof auth.api.getSession),
  spyOn(rolesMod, 'resolveUserRole').mockImplementation(async () => 'super-admin' as 'member'),
];
const app = new Elysia({ prefix: '/api' }).use(aiProvidersApi).use(aiProvidersTestApi);
const PLAIN_KEY = 'sk-test-plaintext-abcdef123456'; // test-only
const prevMaster = process.env.SIMPLE_PM_AI_MASTER_KEY;
const realFetch = globalThis.fetch;
let fetchStatus = 200;
let fetchBody: unknown = {};
let fetchedBodies: string[] = [];
let fetchedAuth: string[] = [];

const form = {
  preset: 'openai',
  adapter: 'openai_chat',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-test',
  enabled: true,
};

function post(path: string, body?: unknown) {
  return app.handle(
    new Request(`http://localhost/api/ai-providers${path}`, {
      method: path.endsWith('/test') ? 'POST' : 'PUT',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
}

const okAnswer = {
  choices: [
    {
      finish_reason: 'tool_calls',
      message: {
        tool_calls: [
          {
            function: { name: 'ping', arguments: JSON.stringify({ ok: true, word: '__NONCE__' }) },
          },
        ],
      },
    },
  ],
  usage: { prompt_tokens: 3, completion_tokens: 2 },
};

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
  await purgeLedgerForFeatureSlots(AI_FEATURES);
  await db.delete(aiProviderSlot).where(inArray(aiProviderSlot.feature, [...AI_FEATURES]));
  resetTestRate();
  fetchStatus = 200;
  fetchBody = okAnswer;
  fetchedBodies = [];
  fetchedAuth = [];
  globalThis.fetch = (async (input: unknown, init?: { body?: unknown; headers?: unknown }) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith('http://localhost/api')) {
      fetchedBodies.push(String(init?.body ?? ''));
      fetchedAuth.push(JSON.stringify(init?.headers ?? {}));
      return new Response(withPingNonce(JSON.stringify(fetchBody), init?.body), {
        status: fetchStatus,
      });
    }
    return realFetch(input as never, init as never);
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

afterAll(async () => {
  await purgeUsageForUser(actorId);
  await purgeLedgerForFeatureSlots(AI_FEATURES);
  await db.delete(aiProviderSlot).where(inArray(aiProviderSlot.feature, [...AI_FEATURES]));
  await db.delete(auditLog).where(eq(auditLog.actorId, actorId));
  await db.delete(user).where(eq(user.id, actorId));
  if (prevMaster === undefined) delete process.env.SIMPLE_PM_AI_MASTER_KEY;
  else process.env.SIMPLE_PM_AI_MASTER_KEY = prevMaster;
  for (const s of spies) s.mockRestore();
  resetTestRate();
});

describe('POST /api/ai-providers/:feature/test', () => {
  test('a working provider answers ok with a latency and records the test', async () => {
    await post('/task_draft', { ...form, apiKey: PLAIN_KEY });
    const res = await post('/task_draft/test');
    const body = (await res.json()) as { ok: boolean; latencyMs: number };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(typeof body.latencyMs).toBe('number');
    const [row] = await db.select().from(aiProviderSlot);
    expect(row?.lastTestOk).toBe(true);
    expect(row?.lastTestedAt).not.toBeNull();
  });

  test('a 401 is ok:false with the auth reason, persisted, and the key is not echoed', async () => {
    await post('/task_draft', { ...form, apiKey: PLAIN_KEY });
    fetchStatus = 401;
    fetchBody = { error: { message: `bad key ${PLAIN_KEY}` } };
    const res = await post('/task_draft/test');
    const text = await res.text();
    const body = JSON.parse(text) as { ok: boolean; reason: string; httpStatus: number };
    expect(body).toMatchObject({ ok: false, reason: 'Key ditolak provider', httpStatus: 401 });
    expect(text).not.toContain(PLAIN_KEY);
    const [row] = await db.select().from(aiProviderSlot);
    expect(row?.lastTestOk).toBe(false);
    expect(row?.lastTestReason).toBe('Key ditolak provider');
  });

  test('an unsaved form is tested with its typed key and is not recorded', async () => {
    const res = await post('/meeting_photo/test', { ...form, apiKey: PLAIN_KEY });
    expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
    expect(fetchedBodies[0]).toContain('image_url');
    expect(await db.select().from(aiProviderSlot)).toHaveLength(0);
  });

  test('a blocked URL in the form is 422 and never fetched', async () => {
    const res = await post('/task_draft/test', {
      ...form,
      baseUrl: 'http://169.254.169.254',
      apiKey: PLAIN_KEY,
    });
    expect(res.status).toBe(422);
    expect(fetchedBodies).toHaveLength(0);
  });

  test('a changed origin without a typed key is 422 and the saved key is never sent', async () => {
    await post('/task_draft', { ...form, apiKey: PLAIN_KEY });
    const res = await post('/task_draft/test', { baseUrl: 'https://api.openai.com:8443/v1' });
    expect(res.status).toBe(422);
    expect(((await res.json()) as { code: string }).code).toBe('AI_KEY_REQUIRED');
    expect(fetchedBodies).toHaveLength(0);
    expect(fetchedAuth.join()).not.toContain(PLAIN_KEY);
  });

  test('the same origin without a typed key reuses the saved key', async () => {
    await post('/task_draft', { ...form, apiKey: PLAIN_KEY });
    const res = await post('/task_draft/test', { baseUrl: 'https://api.openai.com/v1/other' });
    expect(res.status).toBe(200);
    expect(fetchedAuth.join()).toContain(PLAIN_KEY);
  });

  test('the sixth test within a minute is 429 AI_TEST_RATE_LIMITED', async () => {
    const codes: number[] = [];
    let last: { code?: string } = {};
    for (let i = 0; i < 6; i++) {
      const res = await post('/task_draft/test', { ...form, apiKey: PLAIN_KEY });
      codes.push(res.status);
      last = (await res.json()) as { code?: string };
    }
    expect(codes.slice(0, 5).every((c) => c === 200)).toBe(true);
    expect(codes[5]).toBe(429);
    expect(last.code).toBe('AI_TEST_RATE_LIMITED');
  });
});

describe('per-slot auth header', () => {
  // A host the URL check can resolve (it does a DNS lookup); the preset is what makes it a gateway.
  const gateway = { ...form, preset: 'custom' };

  test('PUT persists authHeader and GET returns it; omitted means null', async () => {
    const put = await post('/task_draft', {
      ...gateway,
      authHeader: 'x-api-key',
      apiKey: PLAIN_KEY,
    });
    expect(put.status).toBe(200);
    const list = await app.handle(new Request('http://localhost/api/ai-providers'));
    const body = (await list.json()) as {
      features: Array<{ feature: string; slot: { authHeader: unknown } | null }>;
    };
    expect(body.features.find((f) => f.feature === 'task_draft')?.slot?.authHeader).toBe(
      'x-api-key',
    );
    await post('/task_draft', { ...gateway, apiKey: PLAIN_KEY });
    const [row] = await db.select().from(aiProviderSlot);
    expect(row?.authHeader).toBeNull();
  });

  test('an unknown authHeader is rejected', async () => {
    const res = await post('/task_draft', { ...gateway, authHeader: 'basic' });
    expect(res.status).toBe(422);
  });

  test('the test call sends the chosen header, and bearer by default for openai_chat', async () => {
    await post('/task_draft/test', { ...gateway, authHeader: 'x-api-key', apiKey: PLAIN_KEY });
    const chosen = JSON.parse(fetchedAuth[0] ?? '{}') as Record<string, string>;
    expect(Object.keys(chosen)).toContain('x-api-key');
    expect(Object.keys(chosen)).not.toContain('authorization');
    await post('/task_draft/test', { ...gateway, apiKey: PLAIN_KEY });
    const auto = JSON.parse(fetchedAuth[1] ?? '{}') as Record<string, string>;
    expect(Object.keys(auto)).toContain('authorization');
    expect(Object.keys(auto)).not.toContain('x-api-key');
  });
});
