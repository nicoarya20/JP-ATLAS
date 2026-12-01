// STUB(F0): implemented by C1 in Wave 1 — docs/plans/ai-phase-bcd.md
/** Failover policy and the failover event record. */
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

/** Whether a failure of this kind may move on to the next candidate. */
export function failoverAllowed(_kind: AiFailure): boolean {
  return false;
}

/** Writes one failover event, fire-and-forget. */
export function recordFailover(_e: FailoverEventInput): void {}
