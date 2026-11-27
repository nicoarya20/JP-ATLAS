/**
 * AD-17 / M08: before an Admin blocks, deactivates, rejects or (Super-admin, G-04) deletes someone,
 * `/dashboard/users` asks which live projects that person alone manages. The server refuses the write anyway (409
 * `SOLE_MANAGER`); asking first lets the dialog say so before the Admin fills in a reason.
 */
import type { DeleteBlocker } from '@server/account/delete-precheck';
import { request } from '~/lib/admin-users-api';

export type SoleManagerCheck = { soleManager: boolean; projects: DeleteBlocker[]; total: number };

/** Where an Admin hands a project to another Pengelola (AD-13). */
export const ADMIN_PROJECTS_PATH = '/dashboard/projects';

/** `GET /api/admin/users/:id/sole-manager`. */
export const fetchSoleManager = (userId: string) =>
  request<SoleManagerCheck>(`/api/admin/users/${encodeURIComponent(userId)}/sole-manager`);

/** The check, or null when it failed: the dialog then opens as before and the server still decides. */
export const soleManagerOrUnknown = (userId: string): Promise<SoleManagerCheck | null> =>
  fetchSoleManager(userId).catch(() => null);

/** How many project names the warning lists before "dan N proyek lain". */
export const SOLE_MANAGER_SHOWN = 5;

export const SOLE_MANAGER_COPY = {
  title: (name: string) => `${name} masih Pengelola tunggal`,
  lead: (total: number) => `Orang ini Pengelola tunggal di ${total} proyek — alihkan dulu.`,
  why: {
    ban: 'Bila diblokir sekarang, proyek berikut kehilangan pengelolanya. Tunjuk pengelola lain untuk tiap proyek di halaman Proyek, lalu blokir lagi.',
    deactivate:
      'Bila dinonaktifkan sekarang, proyek berikut kehilangan pengelolanya. Tunjuk pengelola lain untuk tiap proyek di halaman Proyek, lalu nonaktifkan lagi.',
    reject:
      'Bila pendaftarannya ditolak sekarang, proyek berikut kehilangan pengelolanya. Tunjuk pengelola lain untuk tiap proyek di halaman Proyek, lalu tolak lagi.',
    delete:
      'Bila dihapus sekarang, proyek berikut kehilangan pengelolanya. Tunjuk pengelola lain untuk tiap proyek di halaman Proyek, lalu hapus lagi.',
  },
  more: (n: number) => `dan ${n} proyek lain`,
  openProjects: 'Buka halaman Proyek',
  close: 'Tutup',
} as const;

export type SoleManagerAction = keyof typeof SOLE_MANAGER_COPY.why;
