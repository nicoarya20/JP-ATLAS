import { afterAll, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import Elysia from 'elysia';
import { AI_FEATURES } from '../../server/ai/ai.features';
import { invalidateAiSlots } from '../../server/ai/ai.resolve';
import { aiProvidersApi } from '../../server/api/ai-providers';
import { auth } from '../../server/auth';
import { db } from '../../server/db';
import { aiProviderSlot, auditLog, user } from '../../server/db/schema';
import * as rolesMod from '../../server/roles';
import { testUser } from '../support/accounts';

type FeatureRow = { feature: string; active: string; slot: Record<string, unknown> | null };
type Json = {
  features: FeatureRow[];
  masterKeyReady?: boolean;
  allowPrivateUrls?: boolean;
  code?: string;
  error?: string;
};

type Actor = { id: string; email: string } | null;
const ctx: { actor: Actor; role: string } = { actor: null, role: 'member' };
const spies = [
  spyOn(auth.api, 'getSession').mockImplementation((async () =>
    ctx.actor
      ? { user: { approvalStatus: 'approved', ...ctx.actor } }
      : null) as unknown as typeof auth.api.getSession),
  spyOn(rolesMod, 'resolveUserRole').mockImplementation(async () => ctx.role as 'member'),
];
// The `/api` prefix matters: the guard answers /api/* with JSON 401/403 and anything else with a redirect.
const app = new Elysia({ prefix: '/api' }).use(aiProvidersApi);
const TAG = `aip-${crypto.randomUUID().slice(0, 8)}`;
const actorId = `${TAG}-root`;
const PLAIN_KEY = 'sk-test-plaintext-1234567890wxyz'; // test-only
const prevMaster = process.env.SIMPLE_PM_AI_MASTER_KEY;
const prevPrivate = process.env.SIMPLE_PM_AI_ALLOW_PRIVATE_URL;

const form = {
  preset: 'openai',
  adapter: 'openai_chat',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-test',
  enabled: true,
};

async function req(method: string, path: string, body?: unknown) {
  const res = await app.handle(
    new Request(`http://localhost/api/ai-providers${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
  const text = await res.text();
  return { status: res.status, text, body: JSON.parse(text || 'null') as Json };
}

const asSuper = () => {
  ctx.actor = { id: actorId, email: `${actorId}@test.local` };
  ctx.role = 'super-admin';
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
  delete process.env.SIMPLE_PM_AI_ALLOW_PRIVATE_URL;
  await db.delete(aiProviderSlot).where(inArray(aiProviderSlot.feature, [...AI_FEATURES]));
  invalidateAiSlots();
  asSuper();
});

afterAll(async () => {
  await db.delete(aiProviderSlot).where(inArray(aiProviderSlot.feature, [...AI_FEATURES]));
  await db.delete(auditLog).where(eq(auditLog.actorId, actorId));
  await db.delete(user).where(eq(user.id, actorId));
  if (prevMaster === undefined) delete process.env.SIMPLE_PM_AI_MASTER_KEY;
  else process.env.SIMPLE_PM_AI_MASTER_KEY = prevMaster;
  if (prevPrivate === undefined) delete process.env.SIMPLE_PM_AI_ALLOW_PRIVATE_URL;
  else process.env.SIMPLE_PM_AI_ALLOW_PRIVATE_URL = prevPrivate;
  for (const s of spies) s.mockRestore();
  invalidateAiSlots();
});

describe('/api/ai-providers access', () => {
  for (const role of ['member', 'admin']) {
    test(`${role} gets 403`, async () => {
      ctx.role = role;
      expect((await req('GET', '/')).status).toBe(403);
      expect((await req('PUT', '/task_draft', form)).status).toBe(403);
      expect((await req('DELETE', '/task_draft')).status).toBe(403);
    });
  }
});

describe('/api/ai-providers settings', () => {
  test('GET lists the eight features without any key material', async () => {
    const res = await req('GET', '/');
    expect(res.status).toBe(200);
    expect(res.body.features.map((f) => f.feature)).toEqual([
      'default',
      'task_draft',
      'project_draft',
      'meeting_photo',
      'meeting_outcomes',
      'meeting_audio',
      'assistant',
      'meeting_speakers',
    ]);
    expect(res.body.masterKeyReady).toBe(true);
    expect(res.body.allowPrivateUrls).toBe(false);
  });

  test('PUT creates a slot and GET shows only hasKey and the last four', async () => {
    const put = await req('PUT', '/task_draft', { ...form, apiKey: PLAIN_KEY });
    expect(put.status).toBe(200);
    expect(put.body).toMatchObject({ hasKey: true, keyLast4: PLAIN_KEY.slice(-4) });
    const [row] = await db.select().from(aiProviderSlot);
    const get = await req('GET', '/');
    const slot = get.body.features.find((f) => f.feature === 'task_draft')?.slot;
    expect(slot).toMatchObject({ model: 'gpt-test', hasKey: true, keyLast4: PLAIN_KEY.slice(-4) });
    for (const text of [put.text, get.text]) {
      expect(text).not.toContain(PLAIN_KEY);
      expect(text).not.toContain(row?.keyCiphertext ?? 'x-none');
      expect(text).not.toContain(row?.keyIv ?? 'x-none');
      expect(text).not.toContain('keyCiphertext');
    }
    const active = get.body.features.find((f) => f.feature === 'task_draft');
    expect(active?.active).toBe('db');
  });

  test('compatibility mode is off by default, saved by PUT and shown by GET', async () => {
    const off = await req('PUT', '/task_draft', { ...form, apiKey: PLAIN_KEY });
    expect(off.body).toMatchObject({ systemInUser: false });
    const on = await req('PUT', '/task_draft', { ...form, systemInUser: true });
    expect(on.body).toMatchObject({ systemInUser: true });
    const get = await req('GET', '/');
    expect(get.body.features.find((f) => f.feature === 'task_draft')?.slot?.systemInUser).toBe(
      true,
    );
    expect((await req('PUT', '/task_draft', { ...form, systemInUser: 'yes' })).status).toBe(422);
  });

  test('PUT changing the base URL origin without a key is 422; the same origin keeps the key', async () => {
    await req('PUT', '/default', { ...form, apiKey: PLAIN_KEY });
    const [before] = await db.select().from(aiProviderSlot);
    const moved = await req('PUT', '/default', {
      ...form,
      baseUrl: 'https://api.openai.com:8443/v1',
    });
    expect(moved.status).toBe(422);
    expect(moved.body.code).toBe('AI_KEY_REQUIRED');
    const same = await req('PUT', '/default', { ...form, baseUrl: 'https://api.openai.com/v1/x' });
    expect(same.status).toBe(200);
    const [after] = await db.select().from(aiProviderSlot);
    expect(after?.keyCiphertext).toBe(before?.keyCiphertext ?? 'missing');
  });

  test('PUT without apiKey keeps the stored key; clearKey removes it', async () => {
    await req('PUT', '/default', { ...form, apiKey: PLAIN_KEY });
    const [before] = await db.select().from(aiProviderSlot);
    const kept = await req('PUT', '/default', { ...form, model: 'gpt-other', apiKey: '' });
    expect(kept.body).toMatchObject({ model: 'gpt-other', hasKey: true });
    const [after] = await db.select().from(aiProviderSlot);
    expect(after?.keyCiphertext).toBe(before?.keyCiphertext ?? 'missing');
    const cleared = await req('PUT', '/default', { ...form, clearKey: true });
    expect(cleared.body).toMatchObject({ hasKey: false, keyLast4: null });
    const [gone] = await db.select().from(aiProviderSlot);
    expect(gone?.keyCiphertext).toBeNull();
  });

  test('a blocked base URL is 422 AI_BASE_URL_BLOCKED', async () => {
    const res = await req('PUT', '/task_draft', {
      ...form,
      baseUrl: 'http://169.254.169.254/latest',
    });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('AI_BASE_URL_BLOCKED');
    expect(typeof res.body.error).toBe('string');
    const local = await req('PUT', '/task_draft', {
      ...form,
      baseUrl: 'http://localhost:11434/v1',
    });
    expect(local.status).toBe(422);
    process.env.SIMPLE_PM_AI_ALLOW_PRIVATE_URL = 'true';
    const allowed = await req('PUT', '/task_draft', {
      ...form,
      preset: 'ollama',
      baseUrl: 'http://localhost:11434/v1',
    });
    expect(allowed.status).toBe(200);
  });

  test('without a master key PUT is 503 AI_MASTER_KEY_MISSING and GET says so', async () => {
    delete process.env.SIMPLE_PM_AI_MASTER_KEY;
    const put = await req('PUT', '/task_draft', { ...form, apiKey: PLAIN_KEY });
    expect(put.status).toBe(503);
    expect(put.body.code).toBe('AI_MASTER_KEY_MISSING');
    expect((await req('GET', '/')).body.masterKeyReady).toBe(false);
  });

  test('an unknown feature or out-of-range number is rejected', async () => {
    expect((await req('PUT', '/nonsense', form)).status).toBeGreaterThanOrEqual(400);
    expect((await req('PUT', '/task_draft', { ...form, timeoutMs: 10 })).status).toBe(422);
    expect((await req('PUT', '/task_draft', { ...form, maxTokens: 99_999 })).status).toBe(422);
  });

  test('DELETE removes the slot, 404s the second time, and GET falls back', async () => {
    await req('PUT', '/task_draft', { ...form, apiKey: PLAIN_KEY });
    expect((await req('DELETE', '/task_draft')).status).toBe(200);
    const again = await req('DELETE', '/task_draft');
    expect(again.status).toBe(404);
    const get = await req('GET', '/');
    const row = get.body.features.find((f) => f.feature === 'task_draft');
    expect(row?.slot).toBeNull();
    expect(['env', 'none']).toContain(row?.active ?? '');
  });

  test('audit rows carry feature, host and model but never the key', async () => {
    // Earlier tests in this file write ai_provider.update rows for the same actor and model.
    await db.delete(auditLog).where(eq(auditLog.actorId, actorId));
    await req('PUT', '/task_draft', { ...form, apiKey: PLAIN_KEY });
    await req('DELETE', '/task_draft');
    await Bun.sleep(50);
    const rows = await db.select().from(auditLog).where(eq(auditLog.actorId, actorId));
    const actions = rows.map((r) => r.action);
    expect(actions).toContain('ai_provider.update');
    expect(actions).toContain('ai_provider.delete');
    const update = rows.find(
      (r) =>
        r.action === 'ai_provider.update' &&
        (r.meta as { model?: string; feature?: string } | null)?.feature === 'task_draft' &&
        (r.meta as { model?: string } | null)?.model === 'gpt-test',
    );
    expect(update?.meta).toMatchObject({
      feature: 'task_draft',
      adapter: 'openai_chat',
      host: 'api.openai.com',
      model: 'gpt-test',
      keyChanged: true,
      systemInUser: false,
    });
    expect(JSON.stringify(rows)).not.toContain(PLAIN_KEY);
  });
});
