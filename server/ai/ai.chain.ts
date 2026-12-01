// STUB(F0): implemented by C1 in Wave 1 — docs/plans/ai-phase-bcd.md
/** The ordered list of provider settings one feature call may try (primary, then backups). */
import type { ResolvableFeature } from './ai.features';
import { resolveAi } from './ai.resolve';
import type { ResolvedAi } from './ai.types';

/** One candidate in the failover chain and the role its settings came from. */
export type ChainCandidate = { cfg: ResolvedAi; slotRole: 'primary' | 'backup' | 'env' };

/** Candidates for `feature` in the order they are tried; empty when nothing is configured. */
export async function resolveChain(feature: ResolvableFeature): Promise<ChainCandidate[]> {
  const cfg = await resolveAi(feature);
  return cfg ? [{ cfg, slotRole: cfg.source === 'env' ? 'env' : 'primary' }] : [];
}
