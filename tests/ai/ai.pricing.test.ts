import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import { costUsd, invalidatePrices } from '../../server/ai/ai.pricing';
import { recordUsageNow } from '../../server/ai/ai.usage.record';
import { db } from '../../server/db';
import { aiModelPrice, aiUsageEvent } from '../../server/db/schema.ai-usage';

let model: string;
beforeEach(() => {
  model = `b1-price-${crypto.randomUUID().slice(0, 8)}`;
  invalidatePrices();
});
afterEach(async () => {
  await db.delete(aiModelPrice).where(eq(aiModelPrice.model, model));
  invalidatePrices();
});

const price = (input: string, output: string) =>
  db.insert(aiModelPrice).values({ model, inputUsdPerMtok: input, outputUsdPerMtok: output });

describe('costUsd', () => {
  it('is null when the model has no price', async () => {
    expect(await costUsd(model, { inputTokens: 1000, outputTokens: 1000 })).toBeNull();
  });

  it('is null when there is no usage, even with a price', async () => {
    await price('3', '15');
    expect(await costUsd(model, null)).toBeNull();
  });

  it('prices input and output per million tokens, rounded to 6 decimals', async () => {
    await price('3', '15');
    expect(await costUsd(model, { inputTokens: 1_000_000, outputTokens: 500_000 })).toBe(10.5);
    expect(await costUsd(model, { inputTokens: 1, outputTokens: 1 })).toBe(0.000018);
    expect(await costUsd(model, { inputTokens: 0, outputTokens: 0 })).toBe(0);
  });

  it('serves the cache until invalidatePrices, then sees the new price', async () => {
    await price('1', '1');
    expect(await costUsd(model, { inputTokens: 1_000_000, outputTokens: 0 })).toBe(1);
    await db
      .update(aiModelPrice)
      .set({ inputUsdPerMtok: '2' })
      .where(eq(aiModelPrice.model, model));
    expect(await costUsd(model, { inputTokens: 1_000_000, outputTokens: 0 })).toBe(1);
    invalidatePrices();
    expect(await costUsd(model, { inputTokens: 1_000_000, outputTokens: 0 })).toBe(2);
  });
});

describe('ledger cost snapshot', () => {
  const base = {
    feature: 'task_draft',
    slotId: null,
    slotRole: 'env',
    adapter: 'openai_chat',
    source: 'feature',
    userId: null,
    turnId: null,
    attempt: 1,
    status: 'ok',
    failureKind: null,
    httpStatus: null,
    latencyMs: 5,
  } as const;

  it('stores the cost at write time, and null cost without a price', async () => {
    await price('2', '4');
    await recordUsageNow({
      ...base,
      model,
      usage: { inputTokens: 500_000, outputTokens: 250_000 },
    });
    await recordUsageNow({
      ...base,
      model: `${model}-x`,
      usage: { inputTokens: 5, outputTokens: 5 },
    });
    const rows = (await db.select().from(aiUsageEvent)).filter((r) => r.model.startsWith(model));
    const priced = rows.find((r) => r.model === model);
    const unpriced = rows.find((r) => r.model === `${model}-x`);
    expect(Number(priced?.costUsd)).toBe(2);
    expect(unpriced?.costUsd).toBeNull();
    for (const r of rows) await db.delete(aiUsageEvent).where(eq(aiUsageEvent.id, r.id));
  });
});
