/** The ordered list of provider settings one feature call may try (primary, then backups). */
import type { ResolvableFeature } from './ai.features';
import { resolveCandidates } from './ai.resolve';
import type { ResolvedAi } from './ai.types';

/** One candidate in the failover chain and the role its settings came from. */
export type ChainCandidate = { cfg: ResolvedAi; slotRole: 'primary' | 'backup' | 'env' };

/**
 * Candidates for `feature` in the order they are tried; empty when nothing is configured.
 * Order: feature primary, default primary (or env), feature backup, default backup; duplicates dropped.
 */
export async function resolveChain(feature: ResolvableFeature): Promise<ChainCandidate[]> {
  return resolveCandidates(feature);
}
