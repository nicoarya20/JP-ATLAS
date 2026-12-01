// STUB(F0): implemented by B2 in Wave 1 — docs/plans/ai-phase-bcd.md
/** Daily AI quotas from the ledger, counted per day in the team time zone. */
import type { AiCallCtx } from './ai.run.types';

/** The call is over a daily limit; `resetAt` is the next local midnight. */
export class AiQuotaError extends Error {
  readonly code = 'AI_QUOTA_EXCEEDED';
  constructor(readonly resetAt: Date) {
    super(`AI daily quota exceeded until ${resetAt.toISOString()}`);
    this.name = 'AiQuotaError';
  }
}

/** Resolves when the call fits the daily limits; throws `AiQuotaError` otherwise. */
export async function admitCall(_ctx: AiCallCtx): Promise<void> {}

const DAY_MS = 86_400_000;

/** Start of today and the next midnight in the team time zone (the stub uses UTC). */
export async function quotaDayWindow(
  now: Date = new Date(),
): Promise<{ start: Date; resetAt: Date }> {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { start, resetAt: new Date(start.getTime() + DAY_MS) };
}
