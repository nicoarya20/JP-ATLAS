// STUB(F0): implemented by C1 in Wave 1 — docs/plans/ai-phase-bcd.md
/**
 * AI failover events (super-admin only). Same guard pattern as `./ai-providers`: every handler starts with
 * `await requireRole(request, ROLES.SUPER_ADMIN)` from `../guard`.
 */
import { Elysia } from 'elysia';

/** Routes under `/api/ai-providers/failovers`; mounted by `./ai-ops` before `aiProvidersApi`. */
export const aiFailoversApi = new Elysia({ prefix: '/ai-providers/failovers' });
