/**
 * P11 AD-16 / H-I2: how a deactivated account is recognised. "Nonaktifkan" is a permanent ban with
 * this fixed reason (`admin-users.lifecycle.ts`), so the badge needs no new column: a permanent ban
 * carrying exactly this reason reads "Nonaktif", every other ban "Diblokir". Dependency-free, so
 * `/dashboard/users` imports it in the browser.
 */

/** Stored as the ban reason, so the drawer says why the account is off. */
export const DEACTIVATED_REASON = 'Dinonaktifkan oleh Admin';

type BanFields = {
  banned: boolean | null;
  banReason: string | null;
  banExpires: string | Date | null;
};

/** True for an account switched off through "Nonaktifkan akun", not blocked through "Blokir". */
export function isDeactivated(u: BanFields): boolean {
  return Boolean(u.banned) && !u.banExpires && u.banReason === DEACTIVATED_REASON;
}
