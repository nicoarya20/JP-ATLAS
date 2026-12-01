/**
 * AI usage report: totals, daily series, by feature and model, recent errors (super-admin only). Same guard pattern as `./ai-providers`: every handler starts with
 * `await requireRole(request, ROLES.SUPER_ADMIN)` from `../guard`.
 */
import { Elysia, t } from 'elysia';
import { ERRORS_PAGE_DEFAULT, parseRange, usageErrors, usageReport } from '../ai/ai.usage.report';
import { requireRole } from '../guard';
import { ROLES } from '../permissions';

/** Routes under `/api/ai-providers/usage`; mounted by `./ai-ops` before `aiProvidersApi`. */
export const aiUsageApi = new Elysia({ prefix: '/ai-providers/usage' })
  .get(
    '/',
    async ({ request, query }) => {
      await requireRole(request, ROLES.SUPER_ADMIN);
      return usageReport(parseRange(query.range));
    },
    { query: t.Object({ range: t.Optional(t.String()) }) },
  )
  .get(
    '/errors',
    async ({ request, query }) => {
      await requireRole(request, ROLES.SUPER_ADMIN);
      const limit = Number(query.limit);
      return usageErrors(
        query.cursor || undefined,
        Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : ERRORS_PAGE_DEFAULT,
      );
    },
    { query: t.Object({ cursor: t.Optional(t.String()), limit: t.Optional(t.String()) }) },
  );
