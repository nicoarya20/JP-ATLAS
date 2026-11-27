/** Client and copy for P11 AD-16 on `/dashboard/users`: deactivate, revoke sessions, per-person history. */
import type { AdminActivityListResponse } from '~/lib/admin-activity-api';
import { json, request } from '~/lib/admin-users-api';

const userPath = (id: string) => `/api/admin/users/${encodeURIComponent(id)}`;

export const deactivateUser = (id: string) =>
  request<{ ok: true; revokedSessions: number }>(`${userPath(id)}/deactivate`, json('POST', {}));

export const revokeAllSessions = (id: string) =>
  request<{ revoked: number }>(`${userPath(id)}/sessions/revoke`, json('POST', {}));

/** One page of `GET /api/admin/users/:id/history` (same row shape as `/dashboard/activity`). */
export const fetchUserHistory = (id: string, page: number) =>
  request<AdminActivityListResponse>(`${userPath(id)}/history?page=${page}`);

export const userHistoryKey = (id: string, page: number) => ['admin-user-history', id, page];

export const LIFECYCLE_COPY = {
  deactivate: 'Nonaktifkan akun…',
  deactivateTitle: (name: string) => `Nonaktifkan akun ${name}?`,
  deactivateBody:
    'Orang ini tidak bisa masuk lagi, semua sesinya diakhiri, dan namanya tidak muncul lagi di pilihan anggota. Riwayat dan tugasnya tetap tersimpan. Akun bisa diaktifkan lagi lewat "Buka blokir".',
  deactivateConfirm: 'Nonaktifkan akun',
  deactivated: (name: string, n: number) => `Akun ${name} dinonaktifkan. ${n} sesi diakhiri.`,
  deactivateFailed: 'Gagal menonaktifkan akun',
  revoke: (n: number) => `Cabut semua sesi (${n})`,
  revokeNone: 'Tidak ada sesi aktif untuk dicabut',
  revokeTitle: (name: string) => `Cabut semua sesi ${name}?`,
  revokeBody: 'Orang ini keluar dari semua perangkat dan harus masuk lagi. Akunnya tetap aktif.',
  revokeConfirm: 'Cabut semua sesi',
  revoked: (name: string, n: number) => `${n} sesi ${name} dicabut.`,
  revokeFailed: 'Gagal mencabut sesi',
  historyTitle: 'Riwayat akun',
  historyEmpty: 'Belum ada perubahan tercatat untuk akun ini.',
  historyFailed: 'Riwayat gagal dimuat. Coba lagi.',
  historyRetry: 'Coba lagi',
  historyPrev: 'Sebelumnya',
  historyNext: 'Berikutnya',
  historyPage: (page: number, pages: number) => `Halaman ${page} dari ${pages}`,
} as const;
