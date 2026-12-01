// STUB(F0): implemented by C1 in Wave 1 — docs/plans/ai-phase-bcd.md
/** Per-slot circuit breaker kept in memory (globalThis `__simplePmAiBreaker`). */
import type { AiFailure } from './ai.types';

/** The result of one attempt, reported to the breaker. */
export type BreakerOutcome = { ok: true } | { ok: false; kind: AiFailure };

/** Breaker state of one slot, as shown on /dev/ai. */
export type BreakerView = {
  state: 'closed' | 'open' | 'half_open';
  failures: number;
  openUntil: string | null;
  hard: AiFailure | null;
};

/** Whether a call may go to this slot now (null = env settings, never broken). */
export function breakerAllow(_slotId: string | null): boolean {
  return true;
}

/** Records the outcome of one attempt on this slot. */
export function breakerReport(_slotId: string | null, _outcome: BreakerOutcome): void {}

/** Current breaker state of one slot. */
export function breakerView(_slotId: string): BreakerView {
  return { state: 'closed', failures: 0, openUntil: null, hard: null };
}

/** Clears the hard flag and counters after a successful test or save. */
export function clearBreaker(_slotId: string): void {}

/** Test helper: forgets every slot's state. */
export function resetBreakers(): void {}
