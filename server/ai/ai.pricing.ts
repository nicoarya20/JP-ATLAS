/** Model prices (USD per million tokens, or per audio minute for speech-to-text) cached in memory (globalThis `__simplePmAiPrices`). */
import { db } from '../db';
import { aiModelPrice } from '../db/schema.ai-usage';
import type { AiUsage } from './ai.types';

type Price = { input: number; output: number; audioPerMinute: number | null };

/**
 * Published speech-to-text prices (USD per audio minute), verified 1 Dec 2026. Not applied by
 * themselves: the super-admin saves them as a model price, which the settings form can prefill.
 */
export const AUDIO_PRICE_DEFAULTS: Readonly<Record<string, number>> = {
  'whisper-large-v3-turbo': 0.000667, // Groq, $0.04 per hour
  'gpt-transcribe': 0.0045, // OpenAI
};
type Cache = { at: number; prices: Map<string, Price> };

const CACHE_TTL_MS = 60_000;
const CACHE_KEY = '__simplePmAiPrices';
const TOKENS_PER_UNIT = 1_000_000;
const COST_DECIMALS = 1_000_000;
const SECONDS_PER_MINUTE = 60;
const g = globalThis as unknown as Record<string, Cache | null | undefined>;

async function loadPrices(): Promise<Map<string, Price>> {
  const hit = g[CACHE_KEY];
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.prices;
  const prices = new Map<string, Price>();
  for (const row of await db.select().from(aiModelPrice)) {
    prices.set(row.model, {
      input: Number(row.inputUsdPerMtok),
      output: Number(row.outputUsdPerMtok),
      audioPerMinute: row.usdPerAudioMinute === null ? null : Number(row.usdPerAudioMinute),
    });
  }
  g[CACHE_KEY] = { at: Date.now(), prices };
  return prices;
}

/**
 * Cost of one call in USD: the token part (when `usage` is given) plus the audio part
 * (`audioSeconds` / 60 x the per-minute price). Null when the model has no price or no part is priceable.
 */
export async function costUsd(
  model: string,
  usage: AiUsage | null,
  audioSeconds: number | null = null,
): Promise<number | null> {
  const price = (await loadPrices()).get(model);
  if (!price) return null;
  let raw: number | null = null;
  if (usage) {
    raw = (usage.inputTokens * price.input + usage.outputTokens * price.output) / TOKENS_PER_UNIT;
  }
  if (audioSeconds !== null && price.audioPerMinute !== null) {
    raw = (raw ?? 0) + (audioSeconds / SECONDS_PER_MINUTE) * price.audioPerMinute;
  }
  return raw === null ? null : Math.round(raw * COST_DECIMALS) / COST_DECIMALS;
}

/** Drops the cached prices after a price is saved or deleted. */
export function invalidatePrices(): void {
  g[CACHE_KEY] = null;
}
