/**
 * Call context of one AI call (frozen by F0). In its own file so `ai.quota.ts` and `ai.run.ts`
 * can both use it without importing each other.
 */
import type { ResolvableFeature } from './ai.features';

/** What issued the call: a product feature or the assistant (provider tests bypass `ai.run.ts`). */
export type AiCallSource = 'feature' | 'assistant';

/** Who is calling which feature; quotas, the ledger and failover events read it. */
export type AiCallCtx = {
  feature: ResolvableFeature;
  userId: string | null;
  source: AiCallSource;
  turnId?: string;
};
