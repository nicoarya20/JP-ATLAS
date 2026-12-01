/** Writes one ledger row per provider attempt; counts and timings only, never content. */
import { db } from '../db';
import { aiUsageEvent } from '../db/schema.ai-usage';
import { logger } from '../logger';
import type { AiFeature } from './ai.features';
import { costUsd } from './ai.pricing';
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
  status: 'ok' | 'error' | 'aborted';
  failureKind: AiFailure | null;
  httpStatus: number | null;
  latencyMs: number;
  usage: AiUsage | null;
};

async function insertEvent(e: UsageEventInput): Promise<void> {
  const cost = await costUsd(e.model, e.usage);
  await db.insert(aiUsageEvent).values({
    feature: e.feature,
    slotId: e.slotId,
    slotRole: e.slotRole,
    adapter: e.adapter,
    model: e.model,
    source: e.source,
    userId: e.userId,
    turnId: e.turnId,
    attempt: e.attempt,
    status: e.status,
    failureKind: e.failureKind,
    httpStatus: e.httpStatus,
    latencyMs: Math.round(e.latencyMs),
    inputTokens: e.usage?.inputTokens ?? null,
    outputTokens: e.usage?.outputTokens ?? null,
    costUsd: cost === null ? null : cost.toFixed(6),
  });
}

/** Writes the row now and resolves when it is stored; throws on database failure (tests await it). */
export const recordUsageNow = insertEvent;

/** Records one attempt in `ai_usage_event`, fire-and-forget; a failed write is logged, never thrown. */
export function recordUsage(e: UsageEventInput): void {
  insertEvent(e).catch((err: unknown) => {
    logger.warn(
      {
        feature: e.feature,
        source: e.source,
        attempt: e.attempt,
        err: err instanceof Error ? err.message : String(err),
      },
      'ai usage event could not be written',
    );
  });
}
