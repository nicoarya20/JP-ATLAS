// STUB(F0): implemented by B1 in Wave 1 — docs/plans/ai-phase-bcd.md
/** Model prices (USD per million tokens) cached in memory (globalThis `__simplePmAiPrices`). */
import type { AiUsage } from './ai.types';

/** Cost of one call in USD, or null when the model has no price or there is no usage. */
export async function costUsd(_model: string, _usage: AiUsage | null): Promise<number | null> {
  return null;
}

/** Drops the cached prices after a price is saved or deleted. */
export function invalidatePrices(): void {}
