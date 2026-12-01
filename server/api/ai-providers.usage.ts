// STUB(F0): implemented by B2 in Wave 1 — docs/plans/ai-phase-bcd.md
/**
 * AI usage report: totals, daily series, by feature and model, recent errors (super-admin only). Same guard pattern as `./ai-providers`: every handler starts with
 * `await requireRole(request, ROLES.SUPER_ADMIN)` from `../guard`.
 */
import { Elysia } from 'elysia';

/** Routes under `/api/ai-providers/usage`; mounted by `./ai-ops` before `aiProvidersApi`. */
export const aiUsageApi = new Elysia({ prefix: '/ai-providers/usage' });
