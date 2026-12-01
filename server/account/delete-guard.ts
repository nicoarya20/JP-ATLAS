/**
 * Guards for deleting your own account through Better Auth `/delete-user`: open to every role
 * (owner decision 28 Nov 2026, P9 P-1), but never while impersonating, never for a held account
 * (N04/N05: a rejected account must not erase its rejection and sign up again), and never while
 * sole manager of a live project.
 */
import { APIError } from 'better-auth/api';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { user as userTable } from '../db/schema';
import { getDeleteBlockers } from './delete-precheck';
import { heldKindOf } from './status';

/** Refused while an Admin drives the session: the account is not theirs to delete. */
export const DELETE_FORBIDDEN = {
  code: 'DELETE_ACCOUNT_FORBIDDEN',
  message:
    'Akun tidak bisa dihapus selama impersonasi. Berhenti impersonasi dulu; pemilik akun bisa menghapusnya sendiri.',
} as const;
/** Same code for a held (pending, rejected, blocked) account: only an Admin may remove it. */
export const DELETE_HELD_MESSAGE =
  'Akun yang belum disetujui, ditolak, atau diblokir tidak bisa dihapus sendiri. Hubungi Admin.';
export const SOLE_MANAGER_CODE = 'SOLE_MANAGER';

/** "Tunjuk pengelola lain untuk proyek A, B dulu."; the names are the project names only, never people. */
export function soleManagerMessage(names: readonly string[], total: number): string {
  const shown = names.slice(0, 3).join(', ');
  const more = total > 3 ? ` dan ${total - 3} proyek lain` : '';
  return `Tunjuk pengelola lain untuk proyek ${shown}${more} dulu, lalu hapus akun Anda.`;
}

type SessionUser = { id: string; email: string; role?: string | null; emailVerified: boolean };

/**
 * Whether the session behind `request` is an impersonation. `../auth` is imported lazily because
 * it imports this module for its `beforeDelete` hook.
 */
async function isImpersonating(request: Request | undefined): Promise<boolean> {
  if (!request) return false;
  const { auth } = await import('../auth');
  const session = await auth.api.getSession({ headers: request.headers });
  return Boolean(session?.session.impersonatedBy);
}

/** Read fresh from the row, not the session payload, so a rejection made a second ago holds. */
async function isHeld(userId: string): Promise<boolean> {
  const [row] = await db
    .select({
      banned: userTable.banned,
      banExpires: userTable.banExpires,
      approvalStatus: userTable.approvalStatus,
    })
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);
  return !row || heldKindOf(row) !== null;
}

const forbidden = (message: string) =>
  new APIError('FORBIDDEN', { message, code: DELETE_FORBIDDEN.code });

/** `user.deleteUser.beforeDelete`: throws before anything is deleted, so a refusal has no side effect. */
export async function guardSelfDelete(sessionUser: SessionUser, request?: Request): Promise<void> {
  if (await isImpersonating(request)) throw forbidden(DELETE_FORBIDDEN.message);
  if (await isHeld(sessionUser.id)) throw forbidden(DELETE_HELD_MESSAGE);
  const blockers = await getDeleteBlockers(sessionUser.id);
  if (blockers.total > 0) {
    throw new APIError('CONFLICT', {
      message: soleManagerMessage(
        blockers.projects.map((p) => p.name),
        blockers.total,
      ),
      code: SOLE_MANAGER_CODE,
    });
  }
}
