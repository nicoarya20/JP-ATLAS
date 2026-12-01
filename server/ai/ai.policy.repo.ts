/** The `ai_policy` singleton: daily feature limits, token cap, assistant limits, retention and tone. */
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { AI_ASSISTANT_DAILY_DEFAULT, aiPolicy } from '../db/schema.ai-usage';

/** Typed view of the policy row; `updatedAt` is null while nothing was ever saved. */
export type AiPolicy = {
  featureDailyCalls: Record<string, number | null>;
  globalDailyTokenCap: number | null;
  assistantDailyMessages: Record<string, number>;
  assistantRetentionDays: number;
  assistantTone: string | null;
  updatedAt: Date | null;
};

/** Fields an update may change. */
export type AiPolicyPatch = Partial<Omit<AiPolicy, 'updatedAt'>>;

const SINGLETON_ID = 'singleton';
const CACHE_TTL_MS = 10_000;
const DEFAULT_RETENTION_DAYS = 30;
const SLOT = Symbol.for('simple-pm.ai-policy-cache');
type Cache = { at: number; value: AiPolicy };
type Holder = { [SLOT]?: Cache };

function defaults(): AiPolicy {
  return {
    featureDailyCalls: {},
    globalDailyTokenCap: null,
    assistantDailyMessages: { ...AI_ASSISTANT_DAILY_DEFAULT },
    assistantRetentionDays: DEFAULT_RETENTION_DAYS,
    assistantTone: null,
    updatedAt: null,
  };
}

/** Drops the cached policy (after a write, or between tests). */
export function invalidateAiPolicy(): void {
  (globalThis as Holder)[SLOT] = undefined;
}

async function readPolicy(): Promise<AiPolicy> {
  const [row] = await db.select().from(aiPolicy).where(eq(aiPolicy.id, SINGLETON_ID)).limit(1);
  const base = defaults();
  if (!row) return base;
  return {
    featureDailyCalls: { ...(row.featureDailyCalls ?? {}) } as Record<string, number | null>,
    globalDailyTokenCap: row.globalDailyTokenCap,
    assistantDailyMessages: { ...base.assistantDailyMessages, ...row.assistantDailyMessages },
    assistantRetentionDays: row.assistantRetentionDays,
    assistantTone: row.assistantTone,
    updatedAt: row.updatedAt,
  };
}

/** Reads the policy (cached a few seconds); a missing row yields the defaults. */
export async function getAiPolicy(): Promise<AiPolicy> {
  const hit = (globalThis as Holder)[SLOT];
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  const value = await readPolicy();
  (globalThis as Holder)[SLOT] = { at: Date.now(), value };
  return value;
}

/**
 * Saves a partial policy (upsert of the singleton) and returns the fresh result. The two per-key
 * maps merge into a fresh database read, not the cache, so concurrent edits keep each other's keys;
 * `replace: true` overwrites them instead.
 */
export async function updateAiPolicy(
  patch: AiPolicyPatch,
  actorId: string,
  opts: { replace?: boolean } = {},
): Promise<AiPolicy> {
  const current = await readPolicy();
  const next = { ...current, ...patch };
  if (!opts.replace) {
    next.featureDailyCalls = { ...current.featureDailyCalls, ...patch.featureDailyCalls };
    next.assistantDailyMessages = {
      ...current.assistantDailyMessages,
      ...patch.assistantDailyMessages,
    };
  }
  const values = {
    id: SINGLETON_ID,
    featureDailyCalls: next.featureDailyCalls,
    globalDailyTokenCap: next.globalDailyTokenCap,
    assistantDailyMessages: next.assistantDailyMessages,
    assistantRetentionDays: next.assistantRetentionDays,
    assistantTone: next.assistantTone,
    updatedBy: actorId,
  };
  await db
    .insert(aiPolicy)
    .values(values)
    .onConflictDoUpdate({ target: aiPolicy.id, set: { ...values, updatedAt: new Date() } });
  invalidateAiPolicy();
  return getAiPolicy();
}

/** Daily assistant message limit for a role (unknown role falls back to the member default). */
export async function assistantDailyLimit(role: string): Promise<number> {
  const { assistantDailyMessages } = await getAiPolicy();
  return assistantDailyMessages[role] ?? AI_ASSISTANT_DAILY_DEFAULT.member;
}
