/**
 * AI failover events (super-admin only). Same guard pattern as `./ai-providers`: every handler starts with
 * `await requireRole(request, ROLES.SUPER_ADMIN)` from `../guard`.
 */
import { Elysia, status } from 'elysia';
import {
  DEFAULT_FAILOVER_PAGE,
  decodeCursor,
  listFailovers,
  MAX_FAILOVER_PAGE,
} from '../ai/ai.failover.list';
import { requireRole } from '../guard';
import { ROLES } from '../permissions';
import { FailoverQuery } from './ai-providers.schema';

/** Routes under `/api/ai-providers/failovers`; mounted by `./ai-ops` before `aiProvidersApi`. */
export const aiFailoversApi = new Elysia({ prefix: '/ai-providers/failovers' }).get(
  '/',
  async ({ request, query }) => {
    await requireRole(request, ROLES.SUPER_ADMIN);
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;
    if (query.cursor && !cursor) {
      return status(400, {
        error: 'Penanda halaman tidak valid. Muat ulang daftar.',
        code: 'INVALID_CURSOR',
      });
    }
    const limit = Math.min(query.limit ?? DEFAULT_FAILOVER_PAGE, MAX_FAILOVER_PAGE);
    return listFailovers(cursor, limit);
  },
  { query: FailoverQuery },
);
