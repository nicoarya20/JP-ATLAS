/** Failover policy and the failover event record. */
import { db } from '../db';
import { aiFailoverEvent } from '../db/schema';
import { logger } from '../logger';
import type { ResolvableFeature } from './ai.features';
import type { AiFailure } from './ai.types';

/** One switch from a failing slot to the next candidate (or the end of the chain). */
export type FailoverEventInput = {
  feature: ResolvableFeature;
  turnId: string | null;
  fromSlotId: string | null;
  toSlotId: string | null;
  failureKind: AiFailure;
  httpStatus: number | null;
  outcome: 'recovered' | 'exhausted';
};

/** Failures that may move on to the next candidate; the rest are the owner's configuration to fix. */
const FAILOVER_KINDS: ReadonlySet<AiFailure> = new Set([
  'network',
  'timeout',
  'rate_limited',
  'http_server',
]);

/** Whether a failure of this kind may move on to the next candidate. */
export function failoverAllowed(kind: AiFailure): boolean {
  return FAILOVER_KINDS.has(kind);
}

/** Writes one failover event, fire-and-forget. */
export function recordFailover(e: FailoverEventInput): void {
  void db
    .insert(aiFailoverEvent)
    .values({ ...e })
    .catch((err: unknown) => {
      logger.warn(
        {
          err: err instanceof Error ? err.message : String(err),
          feature: e.feature,
          kind: e.failureKind,
        },
        'ai failover event could not be recorded',
      );
    });
}
