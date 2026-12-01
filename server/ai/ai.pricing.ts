/** Model prices (USD per million tokens) cached in memory (globalThis `__simplePmAiPrices`). */
import { db } from '../db';
import { aiModelPrice } from '../db/schema.ai-usage';
import type { AiUsage } from './ai.types';

type Price = { input: number; output: number };
type Cache = { at: number; prices: Map<string, Price> };

const CACHE_TTL_MS = 60_000;
const CACHE_KEY = '__simplePmAiPrices';
const TOKENS_PER_UNIT = 1_000_000;
const COST_DECIMALS = 1_000_000;
const g = globalThis as unknown as Record<string, Cache | null | undefined>;

async function loadPrices(): Promise<Map<string, Price>> {
  const hit = g[CACHE_KEY];
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.prices;
  const prices = new Map<string, Price>();
  for (const row of await db.select().from(aiModelPrice)) {
    prices.set(row.model, {
      input: Number(row.inputUsdPerMtok),
      output: Number(row.outputUsdPerMtok),
    });
  }
  g[CACHE_KEY] = { at: Date.now(), prices };
  return prices;
}

/** Cost of one call in USD, or null when the model has no price or there is no usage. */
export async function costUsd(model: string, usage: AiUsage | null): Promise<number | null> {
  if (!usage) return null;
  const price = (await loadPrices()).get(model);
  if (!price) return null;
  const raw =
    (usage.inputTokens * price.input + usage.outputTokens * price.output) / TOKENS_PER_UNIT;
  return Math.round(raw * COST_DECIMALS) / COST_DECIMALS;
}

/** Drops the cached prices after a price is saved or deleted. */
export function invalidatePrices(): void {
  g[CACHE_KEY] = null;
}
