import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import Elysia from 'elysia';
import { aiOpsApi } from '../../server/api/ai-ops';
import { auth } from '../../server/auth';
import { db } from '../../server/db';
import { aiModelPrice, aiUsageEvent, auditLog, user } from '../../server/db/schema';
import * as rolesMod from '../../server/roles';
import { testUser } from '../support/accounts';

const ctx: { actor: { id: string; email: string } | null; role: string } = {
  actor: null,
  role: 'member',
};
const spies = [
  spyOn(auth.api, 'getSession').mockImplementation((async () =>
    ctx.actor
      ? { user: { approvalStatus: 'approved', ...ctx.actor } }
      : null) as unknown as typeof auth.api.getSession),
  spyOn(rolesMod, 'resolveUserRole').mockImplementation(async () => ctx.role as 'member'),
];
const app = new Elysia({ prefix: '/api' }).use(aiOpsApi);
const root = testUser();
const MODEL = `pr-model-${crypto.randomUUID().slice(0, 8)}`;
const call = (path: string, init?: RequestInit) =>
  app.handle(new Request(`http://localhost/api/ai-providers${path}`, init));
const put = (path: string, body: unknown) =>
  call(path, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

beforeAll(async () => {
  await db.insert(user).values(root);
  await db.insert(aiUsageEvent).values(
    [1, 2, 3].map((i) => ({
      feature: 'task_draft' as const,
      slotRole: 'env' as const,
      adapter: 'openai_chat' as const,
      model: MODEL,
      source: 'feature' as const,
      status: 'error' as const,
      latencyMs: i,
      userId: root.id as string,
    })),
  );
});
afterAll(async () => {
  for (const s of spies) s.mockRestore();
  await db.delete(aiUsageEvent).where(eq(aiUsageEvent.userId, root.id as string));
  await db.delete(aiModelPrice).where(eq(aiModelPrice.model, MODEL));
  await db.delete(auditLog).where(eq(auditLog.actorId, root.id as string));
  await db.delete(user).where(eq(user.id, root.id as string));
});

function as(role: string) {
  ctx.actor = role === 'anon' ? null : { id: root.id as string, email: root.email as string };
  ctx.role = role;
}

describe('usage guard', () => {
  test('anonymous 401, admin 403, member 403', async () => {
    as('anon');
    expect((await call('/usage')).status).toBe(401);
    as('admin');
    expect((await call('/usage')).status).toBe(403);
    expect((await call('/usage/errors')).status).toBe(403);
    expect((await call('/prices')).status).toBe(403);
    expect((await call('/policy')).status).toBe(403);
    as('member');
    expect((await call('/usage')).status).toBe(403);
  });
});

describe('usage as super-admin', () => {
  test('report shape and range', async () => {
    as('super-admin');
    const res = await call('/usage?range=7d');
    expect(res.status).toBe(200);
    const j = (await res.json()) as Record<string, any>;
    expect(j.range).toBe(7);
    expect(j.daily).toHaveLength(7);
    expect(typeof j.zone).toBe('string');
    expect(j.today.errors).toBeGreaterThanOrEqual(3);
    expect(j.unpricedModels).toContain(MODEL);
    expect(((await (await call('/usage?range=999d')).json()) as any).range).toBe(14);
  });

  test('errors paginate with limit and cursor', async () => {
    as('super-admin');
    const p1 = (await (await call('/usage/errors?limit=2')).json()) as any;
    expect(p1.items).toHaveLength(2);
    expect(p1.nextCursor).toBeString();
    const p2 = (await (
      await call(`/usage/errors?limit=2&cursor=${encodeURIComponent(p1.nextCursor)}`)
    ).json()) as any;
    expect(p2.items.length).toBeGreaterThan(0);
    const ids = new Set([...p1.items, ...p2.items].map((i: any) => i.id));
    expect(ids.size).toBe(p1.items.length + p2.items.length);
    const capped = (await (await call('/usage/errors?limit=500')).json()) as any;
    expect(capped.items.length).toBeLessThanOrEqual(50);
    expect((await call('/usage/errors?cursor=garbage')).status).toBe(200);
  });
});

describe('prices', () => {
  test('upsert, list, update, delete with audit and 404', async () => {
    as('super-admin');
    const created = await put('/prices', {
      model: MODEL,
      inputUsdPerMtok: 1.5,
      outputUsdPerMtok: 6,
    });
    expect(created.status).toBe(200);
    const { item } = (await created.json()) as any;
    expect(item).toMatchObject({ model: MODEL, inputUsdPerMtok: 1.5, outputUsdPerMtok: 6 });
    const again = (await (
      await put('/prices', { model: MODEL, inputUsdPerMtok: 2, outputUsdPerMtok: 6 })
    ).json()) as any;
    expect(again.item.id).toBe(item.id);
    const list = (await (await call('/prices')).json()) as any;
    expect(list.items.find((i: any) => i.model === MODEL).inputUsdPerMtok).toBe(2);
    const upd = await put(`/prices/${item.id}`, {
      model: MODEL,
      inputUsdPerMtok: 3,
      outputUsdPerMtok: 9,
    });
    expect(((await upd.json()) as any).item.outputUsdPerMtok).toBe(9);
    const neg = await put('/prices', { model: MODEL, inputUsdPerMtok: -1, outputUsdPerMtok: 1 });
    expect(neg.status).toBe(400);
    expect(((await neg.json()) as any).code).toBe('INVALID_PRICE');
    expect(
      (await put('/prices/nope', { model: 'x', inputUsdPerMtok: 1, outputUsdPerMtok: 1 })).status,
    ).toBe(404);
    const del = await call(`/prices/${item.id}`, { method: 'DELETE' });
    expect(await del.json()).toEqual({ ok: true });
    const gone = await call(`/prices/${item.id}`, { method: 'DELETE' });
    expect(gone.status).toBe(404);
    expect(((await gone.json()) as any).code).toBe('PRICE_NOT_FOUND');
    await Bun.sleep(50);
    const audits = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.actorId, root.id as string));
    expect(audits.filter((a) => a.action === 'ai_price.update').length).toBeGreaterThanOrEqual(3);
  });
});
