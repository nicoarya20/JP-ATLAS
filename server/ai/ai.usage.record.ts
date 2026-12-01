// STUB(F0): implemented by B1 in Wave 1 — docs/plans/ai-phase-bcd.md
/** Writes one ledger row per provider attempt; counts and timings only, never content. */
import type { AiFeature } from './ai.features';
import type { AiAdapterKind, AiFailure, AiUsage } from './ai.types';

/** What issued the call. */
export type UsageSource = 'feature' | 'test' | 'assistant';

/** One provider attempt; there are deliberately no prompt or answer fields. */
export type UsageEventInput = {
  feature: AiFeature;
  slotId: string | null;
  slotRole: 'primary' | 'backup' | 'env';
  adapter: AiAdapterKind;
  model: string;
  source: UsageSource;
  userId: string | null;
  turnId: string | null;
  attempt: number;
  status: 'ok' | 'error';
  failureKind: AiFailure | null;
  httpStatus: number | null;
  latencyMs: number;
  usage: AiUsage | null;
};

/** Records one attempt in `ai_usage_event`, fire-and-forget. */
export function recordUsage(_e: UsageEventInput): void {}
