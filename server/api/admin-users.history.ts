/**
 * `GET /api/admin/users/:id/history` (P11 AD-16): what was done to one person's account, newest
 * first, in the same reading as `/dashboard/activity` — a whitelist of actions an Admin
 * understands, the actor's email masked on the server, no ip/user agent/meta. Read-only.
 */
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { Elysia, t } from 'elysia';
import { AUDIT_ACTIONS, type AuditAction } from '../audit';
import { maskEmail } from '../audit.admin';
import { db } from '../db';
import { auditLog, user } from '../db/schema';
import { fail } from '../pm/respond';
import { adminActivitySelect } from './admin-activity.query';
import { adminContext } from './admin-context';
import { findUserTarget } from './admin-users.query';
import { parsePaging } from './analytics-paging';

/** Account actions written with `target_type = 'user'`; opt-in by name, like the activity whitelist. */
export const PERSON_HISTORY_ACTIONS: readonly AuditAction[] = [
  AUDIT_ACTIONS.USER_APPROVE,
  AUDIT_ACTIONS.USER_REJECT,
  AUDIT_ACTIONS.USER_ROLE_SET,
  AUDIT_ACTIONS.USER_BAN,
  AUDIT_ACTIONS.USER_UNBAN,
  AUDIT_ACTIONS.USER_DEACTIVATE,
  AUDIT_ACTIONS.SESSION_REVOKE,
];
// Leave rows are written with `target_type = 'leave'` and already have their own list in the drawer.

/** Rows per page of the drawer's history. */
export const PERSON_HISTORY_PAGE = 10;
const count = sql<number>`count(*)::int`;

export async function listPersonHistory(userId: string, q: { page?: string; limit?: string }) {
  const { page, limit, offset } = parsePaging(q, PERSON_HISTORY_PAGE);
  const where = and(
    eq(auditLog.targetType, 'user'),
    eq(auditLog.targetId, userId),
    inArray(auditLog.action, [...PERSON_HISTORY_ACTIONS]),
  );
  const [rows, [totals]] = await Promise.all([
    db
      .select(adminActivitySelect)
      .from(auditLog)
      .leftJoin(user, eq(auditLog.actorId, user.id))
      .where(where)
      .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
      .limit(limit)
      .offset(offset),
    db.select({ count }).from(auditLog).where(where),
  ]);
  return {
    // Masked here, never in the browser (CLAUDE.md §12), exactly as `/dashboard/activity` does.
    rows: rows.map((r) => ({ ...r, actorEmail: maskEmail(r.actorEmail) })),
    total: totals?.count ?? 0,
    page,
    limit,
  };
}

export const adminUserHistoryApi = new Elysia().use(adminContext).get(
  '/users/:id/history',
  async ({ params, query, status }) => {
    const target = await findUserTarget(params.id);
    if (!target) return fail(status, 'NOT_FOUND', { error: 'Pengguna tidak ditemukan.' });
    return listPersonHistory(target.id, query);
  },
  {
    params: t.Object({ id: t.String() }),
    query: t.Object({ page: t.Optional(t.String()), limit: t.Optional(t.String()) }),
  },
);
