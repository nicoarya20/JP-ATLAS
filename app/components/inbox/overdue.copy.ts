/** Indonesian copy of the "Terlambat" card's three actions (H-C10). */
import { formatCalendarDate } from '~/components/ui/DateText';

export const OVERDUE_COPY = {
  actionsLabel: 'Tindakan untuk tugas terlambat',
  complete: 'Sudah selesai',
  completeDone: (n: number) => `#${n} ditandai selesai.`,
  completeFailed: 'Gagal menandai selesai',
  reschedule: 'Geser tenggat',
  rescheduleTitle: (n: number) => `Geser tenggat #${n}`,
  rescheduleBody:
    'Pilih tenggat baru dan tulis alasannya. Alasan dicatat sebagai komentar di tugas.',
  newDue: 'Tenggat baru',
  datePlaceholder: 'Pilih atau ketik tanggal',
  reason: 'Alasan',
  reasonPlaceholder: 'Mis. menunggu data dari klien',
  dueRequired: 'Pilih tenggat baru dulu.',
  dueInPast: 'Tenggat baru tidak boleh sebelum hari ini.',
  reasonRequired: 'Tulis alasannya agar tim paham.',
  rescheduleConfirm: 'Simpan tenggat baru',
  rescheduleDone: (date: string) => `Tenggat digeser ke ${date}.`,
  rescheduleFailed: 'Gagal menggeser tenggat',
  reasonFailedTitle: 'Alasan belum terkirim',
  reasonFailed: 'Tenggat tersimpan, tetapi alasannya gagal dikirim. Tulis ulang di komentar tugas.',
  reasonComment: (date: string, reason: string) =>
    `Tenggat digeser ke ${formatCalendarDate(date)}. Alasan: ${reason}`,
  help: 'Minta bantuan',
  helpDone: (managers: number) =>
    managers > 0
      ? 'Permintaan bantuan terkirim ke pengelola proyek.'
      : 'Komentar terkirim. Belum ada pengelola lain yang bisa diberi tahu.',
  helpFailed: 'Gagal meminta bantuan',
  dueLine: (date: string, days: number) =>
    days > 0 ? `Tenggat ${date} · terlambat ${days} hari` : `Tenggat ${date}`,
} as const;

/** Shortest reason the dialog accepts, counted after trimming. */
export const RESCHEDULE_REASON_MIN = 3;
/** Longest reason; the comment limit on the server is far above it. */
export const RESCHEDULE_REASON_MAX = 500;
