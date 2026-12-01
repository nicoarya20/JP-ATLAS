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

/** Consecutive failures that open the breaker. */
export const BREAKER_FAILURE_THRESHOLD = 3;
/** First cooldown after the breaker opens. */
export const BREAKER_BASE_COOLDOWN_MS = 30_000;
/** The cooldown doubles on every failed probe up to this cap. */
export const BREAKER_MAX_COOLDOWN_MS = 300_000;
/** Failure kinds that mark a slot red until it is saved or tested again. */
const HARD_KINDS: ReadonlySet<AiFailure> = new Set([
  'auth',
  'not_found',
  'unsupported',
  'http_client',
]);

type Entry = {
  failures: number;
  cooldownMs: number;
  openUntil: number | null;
  probing: boolean;
  hard: AiFailure | null;
};

const KEY = '__simplePmAiBreaker';
const g = globalThis as unknown as Record<string, Map<string, Entry> | undefined>;
let clock: () => number = Date.now;

/** Test helper: replaces the clock (pass nothing to restore `Date.now`). */
export function setBreakerClock(fn?: () => number): void {
  clock = fn ?? Date.now;
}

function store(): Map<string, Entry> {
  let m = g[KEY];
  if (!m) {
    m = new Map();
    g[KEY] = m;
  }
  return m;
}

function fresh(): Entry {
  return {
    failures: 0,
    cooldownMs: BREAKER_BASE_COOLDOWN_MS,
    openUntil: null,
    probing: false,
    hard: null,
  };
}

/** Whether a call may go to this slot now (null = env settings, never broken). */
export function breakerAllow(slotId: string | null): boolean {
  if (slotId === null) return true;
  const e = store().get(slotId);
  if (!e) return true;
  if (e.hard) return false;
  if (e.openUntil === null) return true;
  if (clock() < e.openUntil || e.probing) return false;
  e.probing = true; // half-open: exactly one probe
  return true;
}

/** Records the outcome of one attempt on this slot. */
export function breakerReport(slotId: string | null, outcome: BreakerOutcome): void {
  if (slotId === null) return;
  const m = store();
  if (outcome.ok) {
    if (!m.get(slotId)?.hard) m.delete(slotId);
    return;
  }
  const e = m.get(slotId) ?? fresh();
  m.set(slotId, e);
  if (HARD_KINDS.has(outcome.kind)) {
    e.hard = outcome.kind;
    e.probing = false;
    return;
  }
  const wasProbe = e.probing;
  e.probing = false;
  e.failures += 1;
  if (wasProbe) {
    e.cooldownMs = Math.min(e.cooldownMs * 2, BREAKER_MAX_COOLDOWN_MS);
    e.openUntil = clock() + e.cooldownMs;
  } else if (e.failures >= BREAKER_FAILURE_THRESHOLD && e.openUntil === null) {
    e.openUntil = clock() + e.cooldownMs;
  }
}

/** Frees a half-open probe that ended without an outcome (abort, early close, non-AI error). */
export function breakerRelease(slotId: string | null): void {
  if (slotId === null) return;
  const e = store().get(slotId);
  if (e) e.probing = false;
}

/** Current breaker state of one slot. */
export function breakerView(slotId: string): BreakerView {
  const e = store().get(slotId);
  if (!e) return { state: 'closed', failures: 0, openUntil: null, hard: null };
  let state: BreakerView['state'] = 'closed';
  if (e.openUntil !== null) state = e.probing || clock() >= e.openUntil ? 'half_open' : 'open';
  return {
    state,
    failures: e.failures,
    openUntil: e.openUntil === null ? null : new Date(e.openUntil).toISOString(),
    hard: e.hard,
  };
}

/** Clears the hard flag and counters after a successful test or save. */
export function clearBreaker(slotId: string): void {
  store().delete(slotId);
}

/** Test helper: forgets every slot's state. */
export function resetBreakers(): void {
  store().clear();
}
