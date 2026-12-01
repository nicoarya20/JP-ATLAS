import { afterAll, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import Elysia from 'elysia';
import * as pricing from '../../server/ai/ai.pricing';
import { aiPricesApi } from '../../server/api/ai-providers.prices';
import { auth } from '../../server/auth';
import { db } from '../../server/db';
import { aiModelPrice, auditLog, user } from '../../server/db/schema';
import * as rolesMod from '../../server/roles';
import { testUser } from '../support/accounts';

const root = testUser();
const ctx = { role: 'super-admin' };
const invalidate = spyOn(pricing, 'invalidatePrices');
const spies = [
  invalidate,
  spyOn(auth.api, 'getSession').mockImplementation((async () => ({
    user: { approvalStatus: 'approved', id: root.id, email: root.email },
  })) as unknown as typeof auth.api.getSession),
  spyOn(rolesMod, 'resolveUserRole').mockImplementation(async () => ctx.role as 'member'),
];
const app = new Elysia({ prefix: '/api' }).use(aiPricesApi);
const MODEL = `price-model-${crypto.randomUUID().slice(0, 8)}`;
const call = (path: string, method = 'GET', body?: unknown) =>
  app.handle(
    new Request(`http://localhost/api/ai-providers/prices${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
const price = (over = {}) => ({ model: MODEL, inputUsdPerMtok: 1, outputUsdPerMtok: 2, ...over });

beforeAll(async () => {
  await db.insert(user).values(root);
});
beforeEach(() => {
  ctx.role = 'super-admin';
  invalidate.mockClear();
});
afterAll(async () => {
  for (const s of spies) s.mockRestore();
  await db.delete(aiModelPrice).where(eq(aiModelPrice.model, MODEL));
  await db.delete(auditLog).where(eq(auditLog.actorId, root.id as string));
  await db.delete(user).where(eq(user.id, root.id as string));
});

type Row = { id: string; model: string; [k: string]: unknown };
type Json = { item: Row & Record<string, number | null>; items: Row[]; code?: string };

describe('prices API', () => {
  test('stores a per-minute audio price and rejects a negative one', async () => {
    const saved = (await (
      await call('', 'PUT', price({ usdPerAudioMinute: 0.0045 }))
    ).json()) as Json;
    expect(saved.item.usdPerAudioMinute).toBe(0.0045);
    const cleared = (await (
      await call('', 'PUT', price({ usdPerAudioMinute: null }))
    ).json()) as Json;
    expect(cleared.item.usdPerAudioMinute).toBeNull();
    const bad = await call('', 'PUT', price({ usdPerAudioMinute: -1 }));
    expect(bad.status).toBe(400);
  });

  test('admin gets 403 on every verb', async () => {
    ctx.role = 'admin';
    expect((await call('')).status).toBe(403);
    expect((await call('', 'PUT', price())).status).toBe(403);
    expect((await call('/x', 'PUT', price())).status).toBe(403);
    expect((await call('/x', 'DELETE')).status).toBe(403);
    expect(invalidate).not.toHaveBeenCalled();
  });

  test('super-admin lists, upserts and rejects invalid prices', async () => {
    const created = await call('', 'PUT', price());
    expect(created.status).toBe(200);
    const { item } = (await created.json()) as Json;
    expect(invalidate).toHaveBeenCalledTimes(1);
    const again = (await (await call('', 'PUT', price({ inputUsdPerMtok: 5 }))).json()) as Json;
    expect(again.item.id).toBe(item.id);
    expect(again.item.inputUsdPerMtok).toBe(5);
    const list = (await (await call('')).json()) as Json;
    expect(list.items.some((i: Row) => i.model === MODEL)).toBe(true);
    invalidate.mockClear();
    for (const bad of [
      price({ inputUsdPerMtok: -1 }),
      price({ outputUsdPerMtok: -0.01 }),
      price({ model: '  ' }),
    ]) {
      const res = await call('', 'PUT', bad);
      expect(res.status).toBe(400);
      expect(((await res.json()) as Json).code).toBe('INVALID_PRICE');
    }
    expect(invalidate).not.toHaveBeenCalled();
  });

  test('PUT /:id updates or 404s; DELETE removes then 404s; audit rows written', async () => {
    const { item } = (await (await call('', 'PUT', price())).json()) as Json;
    const upd = await call(`/${item.id}`, 'PUT', price({ outputUsdPerMtok: 9 }));
    expect(((await upd.json()) as Json).item.outputUsdPerMtok).toBe(9);
    const missing = await call('/nope', 'PUT', price());
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as Json).code).toBe('PRICE_NOT_FOUND');
    invalidate.mockClear();
    const del = await call(`/${item.id}`, 'DELETE');
    expect(del.status).toBe(200);
    expect(await del.json()).toEqual({ ok: true });
    expect(invalidate).toHaveBeenCalledTimes(1);
    const gone = await call(`/${item.id}`, 'DELETE');
    expect(gone.status).toBe(404);
    expect(((await gone.json()) as Json).code).toBe('PRICE_NOT_FOUND');
    await Bun.sleep(80);
    const rows = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.actorId, root.id as string));
    const mine = rows.filter(
      (r) => r.action === 'ai_price.update' && r.targetId === `price:${MODEL}`,
    );
    expect(mine.length).toBeGreaterThanOrEqual(3);
  });
});
