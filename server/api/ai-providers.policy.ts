// STUB(F0): implemented by B2 in Wave 1 — docs/plans/ai-phase-bcd.md
/**
 * AI policy: daily limits, token cap, assistant limits, retention and tone (super-admin only). Same guard pattern as `./ai-providers`: every handler starts with
 * `await requireRole(request, ROLES.SUPER_ADMIN)` from `../guard`.
 */
import { Elysia } from 'elysia';

/** Routes under `/api/ai-providers/policy`; mounted by `./ai-ops` before `aiProvidersApi`. */
export const aiPolicyApi = new Elysia({ prefix: '/ai-providers/policy' });
