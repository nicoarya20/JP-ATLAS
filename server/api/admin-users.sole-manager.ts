/**
 * AD-17 / M08: the "Pengelola tunggal" pre-check under `/api/admin/users/:id`. Blocking someone
 * (or rejecting an account) who alone manages live projects would leave those projects without a
 * manager, so `/dashboard/users` warns first and the ban/reject writes refuse with 409
 * `SOLE_MANAGER` until the projects get another manager (`/dashboard/projects`). Reuses the
 * self-delete query (`getDeleteBlockers`): live, unfinished projects nobody else manages.
 */
import { Elysia, t } from 'elysia';
import { SOLE_MANAGER_CODE } from '../account/delete-guard';
import { type DeleteBlockers, getDeleteBlockers } from '../account/delete-precheck';
import { fail } from '../pm/respond';
import { adminContext } from './admin-context';
import { findUserTarget } from './admin-users.query';

/** "Orang ini Pengelola tunggal di 2 proyek. …"; names stay in `projects`, the text has the count only. */
export const soleManagerMessage = (total: number) =>
  `Orang ini Pengelola tunggal di ${total} proyek. Alihkan pengelolanya dulu di halaman Proyek, lalu coba lagi.`;

/** The 409 body a refused ban/reject answers with: the uniform `{ error, code }` plus the projects. */
export const soleManagerBody = (b: DeleteBlockers) => ({
  error: soleManagerMessage(b.total),
  code: SOLE_MANAGER_CODE,
  projects: b.projects,
  total: b.total,
});

/** The projects `userId` alone manages, or null when there are none (the action is safe). */
export async function soleManagerBlockers(userId: string): Promise<DeleteBlockers | null> {
  const b = await getDeleteBlockers(userId);
  return b.total > 0 ? b : null;
}

export const adminSoleManagerApi = new Elysia().use(adminContext).get(
  '/users/:id/sole-manager',
  async ({ params, status }) => {
    const target = await findUserTarget(params.id);
    if (!target) return fail(status, 'NOT_FOUND', { error: 'Pengguna tidak ditemukan.' });
    const { projects, total } = await getDeleteBlockers(target.id);
    return { soleManager: total > 0, projects, total };
  },
  { params: t.Object({ id: t.String() }) },
);
