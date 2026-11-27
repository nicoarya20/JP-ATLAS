/**
 * P11 AD-16 under `/api/admin/users/:id`: switch off the account of someone who left, and end every
 * live session of one person. Nested in `admin-moderation`; `canActOnUser` decides as for a ban,
 * so an Admin cannot touch another Admin, themselves, or anyone while impersonating.
 *
 * "Nonaktifkan" is the existing ban mechanism, made permanent and named: Better Auth already blocks
 * the sign-in, the people pickers already skip a banned account (`isBanActive`), "Buka blokir"
 * turns it back on, and no migration is needed. What it adds over "Blokir akun" is a one-step T2
 * flow with a fixed reason and its own audit action, so the history reads "dinonaktifkan".
 */
import { Elysia, t } from 'elysia';
import { canActOnUser } from '../access/user.policy';
import { AUDIT_ACTIONS, audit } from '../audit';
import { auth } from '../auth';
import { db } from '../db';
import { emitUserDecided } from '../notification/emit.account';
import { fail } from '../pm/respond';
import { adminContext, callerOf } from './admin-context';
import { findUserTarget } from './admin-users.query';
import { soleManagerBlockers, soleManagerBody } from './admin-users.sole-manager';
import { revokeUserSessions } from './sessions.query';

/** Stored as the ban reason, so the drawer says why the account is off. */
export const DEACTIVATED_REASON = 'Dinonaktifkan oleh Admin';
const Params = t.Object({ id: t.String() });
const NOT_FOUND = { error: 'Pengguna tidak ditemukan.' };

export const adminUserLifecycleApi = new Elysia()
  .use(adminContext)
  /** Permanent ban + every session ended; a sole project manager is refused first (409, AD-17). */
  .post(
    '/users/:id/deactivate',
    async (ctx) => {
      const { params, request, status } = ctx;
      const { actor, principal } = callerOf(ctx);
      const target = await findUserTarget(params.id);
      if (!target) return fail(status, 'NOT_FOUND', NOT_FOUND);
      const decision = canActOnUser(principal, target);
      if (!decision.ok) return fail(status, decision.code);
      const blockers = await soleManagerBlockers(target.id);
      if (blockers) return status(409, soleManagerBody(blockers));
      await auth.api.banUser({
        headers: request.headers,
        body: { userId: target.id, banReason: DEACTIVATED_REASON },
      });
      // Same as a ban: an open approval card for this person leaves every Admin's Inbox.
      await emitUserDecided(db, target.id, { by: actor.user.id });
      const revoked = await revokeUserSessions(target.id);
      void audit({
        actor: actor.user,
        headers: request.headers,
        action: AUDIT_ACTIONS.USER_DEACTIVATE,
        targetType: 'user',
        targetId: target.id,
        summary: `Akun dinonaktifkan; ${revoked} sesi dicabut`,
        meta: { revokedSessions: revoked },
      });
      return { ok: true, revokedSessions: revoked };
    },
    { params: Params },
  )
  /** Ends every live session of the person (the `/dev/sessions` revoke-all query); they sign in again. */
  .post(
    '/users/:id/sessions/revoke',
    async (ctx) => {
      const { params, request, status } = ctx;
      const { actor, principal } = callerOf(ctx);
      const target = await findUserTarget(params.id);
      if (!target) return fail(status, 'NOT_FOUND', NOT_FOUND);
      const decision = canActOnUser(principal, target);
      if (!decision.ok) return fail(status, decision.code);
      const revoked = await revokeUserSessions(target.id);
      void audit({
        actor: actor.user,
        headers: request.headers,
        action: AUDIT_ACTIONS.SESSION_REVOKE,
        targetType: 'user',
        targetId: target.id,
        summary: `${revoked} sesi dicabut dari halaman Pengguna`,
        meta: { revoked },
      });
      return { revoked };
    },
    { params: Params },
  );
