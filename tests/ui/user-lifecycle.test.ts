/** P11 AD-16 on /dashboard/users: which accounts offer "Nonaktifkan" and "Cabut semua sesi", and their wording. */
import { describe, expect, it } from 'bun:test';
import { SOLE_MANAGER_COPY } from '../../app/components/users/sole-manager';
import { type UserPermissions, userAccess } from '../../app/components/users/user-access';
import { LIFECYCLE_COPY } from '../../app/components/users/user-lifecycle';
import type { AdminUser } from '../../app/lib/admin-users-api';

const FUTURE = '2999-01-01T00:00:00Z'; // test-only
const PAST = '2001-01-01T00:00:00Z'; // test-only
const user = (over: Partial<AdminUser> = {}): AdminUser => ({
  id: 'u-target',
  name: 'Bu Ani',
  email: 'ani@kantor.id', // test-only
  emailVerified: true,
  image: null,
  role: 'member',
  banned: false,
  banReason: null,
  banExpires: null,
  approvalStatus: 'approved',
  approvalReason: null,
  createdAt: '2026-10-01T00:00:00Z',
  lastLoginAt: null,
  loginCount: 0,
  activeSessions: 2,
  providers: [],
  ...over,
});
const admin: UserPermissions = {
  actorRole: 'admin',
  currentUserId: 'u-admin',
  impersonating: false,
};
const superAdmin: UserPermissions = { ...admin, actorRole: 'super-admin', currentUserId: 'u-sa' };

describe('userAccess for AD-16', () => {
  it('offers both actions on an active member', () => {
    const a = userAccess(user(), admin);
    expect([a.deactivate, a.revokeSessions]).toEqual([true, true]);
  });

  it('hides "Nonaktifkan" while the account is blocked, until the block runs out', () => {
    expect(userAccess(user({ banned: true }), admin).deactivate).toBe(false);
    expect(userAccess(user({ banned: true, banExpires: FUTURE }), admin).deactivate).toBe(false);
    expect(userAccess(user({ banned: true, banExpires: PAST }), admin).deactivate).toBe(true);
    // Ending sessions stays open: a blocked person may still hold one from before.
    expect(userAccess(user({ banned: true }), admin).revokeSessions).toBe(true);
  });

  it('keeps an Admin away from another Admin, themselves and while impersonating', () => {
    for (const a of [
      userAccess(user({ role: 'admin' }), admin),
      userAccess(user({ id: 'u-admin', role: 'admin' }), admin),
      userAccess(user(), { ...superAdmin, impersonating: true }),
    ]) {
      expect([a.deactivate, a.revokeSessions]).toEqual([false, false]);
    }
    expect(userAccess(user({ role: 'admin' }), superAdmin).deactivate).toBe(true);
  });
});

describe('AD-16 wording', () => {
  it('counts the sessions on the button and says when there is none', () => {
    expect(LIFECYCLE_COPY.revoke(3)).toBe('Cabut semua sesi (3)');
    expect(LIFECYCLE_COPY.revokeNone).toBe('Tidak ada sesi aktif untuk dicabut');
  });

  it('explains the deactivation and its way back', () => {
    expect(LIFECYCLE_COPY.deactivateBody).toContain('semua sesinya diakhiri');
    expect(LIFECYCLE_COPY.deactivateBody).toContain('Buka blokir');
    expect(LIFECYCLE_COPY.deactivated('Bu Ani', 2)).toBe(
      'Akun Bu Ani dinonaktifkan. 2 sesi diakhiri.',
    );
  });

  it('has a sole-manager warning worded for deactivation', () => {
    expect(SOLE_MANAGER_COPY.why.deactivate).toContain('lalu nonaktifkan lagi');
  });
});
