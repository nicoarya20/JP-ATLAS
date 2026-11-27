/** Indonesian copy for the task screens (lane L3); enum labels stay in `~/lib/pm-labels`. */
import type { ScheduleGroup } from '@server/metrics/schedule';
import type { TaskCancelCategory } from '@server/pm/enums';
import type { PmCode } from '@server/pm/errors';

export const NOT_FOUND_TEXT = 'Tugas tidak ditemukan atau Anda tidak punya akses.';

/** The one name of "create a task", on the Tugas page, its empty state and the project tab (UX §6). */
export const NEW_TASK_LABEL = 'Tugas baru';

/** Shown, and followed by an automatic reload, when someone else changed the task first (409). */
export const STATE_CONFLICT_TEXT = 'Tugas ini baru saja diubah orang lain.';

/** Labels of the one next-step button a row shows (glossary R11 §3.4). */
export const NEXT_STEP_LABELS = {
  start: 'Mulai kerjakan',
  complete: 'Tandai selesai',
} as const;

/** "Tugas saya" schedule groups, in display order (P3 §2 Tugas ①). */
export const SCHEDULE_GROUP_LABELS: Record<ScheduleGroup, string> = {
  overdue: 'Terlambat',
  today: 'Hari ini',
  tomorrow: 'Besok',
  week: 'Minggu ini',
  later: 'Nanti',
  none: 'Tanpa tenggat',
};

export const LIST_COPY = {
  tableLabel: 'Daftar tugas',
  colTask: 'Tugas',
  colKind: 'Jenis',
  colStatus: 'Status',
  colAssignee: 'Mengerjakan',
  colDue: 'Tenggat',
  colPriority: 'Prioritas',
  // QC-10: an unassigned task in "Tugas saya" is one the viewer created; say plainly nobody works on it.
  noAssignee: 'Belum ada yang mengerjakan',
  noDue: 'Tanpa tenggat',
  showMore: 'Tampilkan lebih banyak',
  loading: 'Memuat daftar tugas',
  loadFailed: 'Daftar tugas gagal dimuat.',
  loadMoreFailed: 'Tugas berikutnya gagal dimuat.',
  retry: 'Coba lagi',
  groupCount: (label: string, n: number | string) => `${label} (${n})`,
  /** The handle people read aloud ("tugas 42") and type into the search box as `#42` (M16). */
  taskNumber: (n: number) => `#${n}`,
  /** Read out instead of the bare phase name, so the badge says what kind of word it is. */
  inPhase: (name: string) => `Tahapan: ${name}`,
} as const;

/** Empty states (K8): first use vs. a filter that matches nothing. */
export const EMPTY_COPY = {
  mineTitle: 'Belum ada tugas untuk Anda.',
  mineHint: 'Tugas yang ditunjuk ke Anda akan muncul di sini.',
  allTitle: 'Belum ada tugas.',
  allHint: 'Tugas dari proyek yang Anda ikuti akan muncul di sini.',
  projectTitle: 'Belum ada tugas di proyek ini.',
  projectHint: 'Tambahkan tugas pertama.',
  filteredTitle: 'Tidak ada tugas yang cocok dengan saringan ini.',
  filteredHint: 'Ubah atau hapus saringan, lalu lihat lagi.',
  resetFilters: 'Hapus saringan',
  create: NEW_TASK_LABEL,
} as const;

/** Toast texts for `useTaskActions`. */
export const ACTION_COPY = {
  created: (title: string) => `Tugas "${title}" dibuat.`,
  updated: 'Perubahan tugas disimpan.',
  started: 'Tugas mulai dikerjakan.',
  // Starting a task nobody works on makes the viewer its assignee (QC-10): the toast says so.
  startedClaimed: 'Tugas mulai dikerjakan dan kini tercatat atas nama Anda.',
  completed: 'Tugas ditandai selesai.',
  canceled: 'Tugas dibatalkan. Tugas tetap tercatat dan bisa dipulihkan.',
  reopened: 'Tugas dibuka lagi.',
  uncanceled: 'Tugas dipulihkan.',
  unstarted: 'Tugas kembali ke Belum dikerjakan.',
  createFailed: 'Gagal membuat tugas',
  updateFailed: 'Gagal menyimpan tugas',
  stepFailed: 'Gagal mengubah status tugas',
  cancelFailed: 'Gagal membatalkan tugas',
  reopenFailed: 'Gagal membuka lagi tugas',
  uncancelFailed: 'Gagal memulihkan tugas',
  unstartFailed: 'Gagal membatalkan mulai tugas',
} as const;

/**
 * "Hapus ke Sampah" (S6 D1, T1): no dialog, the task goes to the Trash and the toast offers "Urungkan".
 * The verb names where it goes (wireframe Tugas ⑧); the hint adds that nothing is erased yet.
 */
export const DELETE_COPY = {
  menuItem: 'Hapus ke Sampah',
  rowMenuLabel: (number: number) => `Aksi lain untuk tugas #${number}`,
  hint: 'Dipindah ke Sampah. Bisa dipulihkan dari halaman Sampah.',
  deleted: 'Tugas dihapus.',
  deleteFailed: 'Gagal menghapus tugas',
  restored: (number: number) => `Tugas #${number} dipulihkan.`,
  restoreFailed: 'Gagal memulihkan tugas',
} as const;

/**
 * Task-specific wording for API error codes; wins over the server text. Codes not listed fall back
 * to the server's own message (handlers write it for the user).
 */
export const TASK_ERROR_MESSAGES: Partial<Record<PmCode, string>> = {
  NOT_FOUND: NOT_FOUND_TEXT,
  STATE_CONFLICT: STATE_CONFLICT_TEXT,
  WRONG_STATE: 'Langkah ini tidak bisa dilakukan pada status tugas sekarang. Muat ulang halaman.',
  NOT_MEMBER: 'Anda belum menjadi anggota proyek ini, jadi belum bisa mengubah tugasnya.',
  NOT_OWNER:
    'Hanya pembuat tugas, yang mengerjakan, atau pengelola proyek yang boleh melakukan ini.',
  REASON_REQUIRED: 'Tuliskan alasannya agar tim paham.',
  CANCEL_NOTE_REQUIRED: "Memilih 'Lainnya' perlu catatan singkat.",
  PROJECT_IN_TRASH: 'Proyek tugas ini ada di Sampah. Pulihkan proyeknya dulu.',
  IMPERSONATING: 'Saat menyamar sebagai pengguna lain, aksi ini dinonaktifkan.',
};

/** The Tugas page (S2-10, P3 §2 Tugas ①②). */
export const PAGE_COPY = {
  title: 'Tugas',
  description: 'Tugas yang perlu Anda kerjakan dan tugas dari proyek yang Anda ikuti.',
  create: NEW_TASK_LABEL,
  // Q5: every task belongs to a project, so someone outside every project cannot create one yet.
  createBlocked:
    'Anda belum masuk proyek apa pun, jadi belum bisa membuat tugas. Minta Pengelola proyek menambahkan Anda.',
} as const;

/** Search, scope toggle, status chips, filters and sort of the task list. */
export const FILTER_COPY = {
  searchLabel: 'Cari tugas',
  searchPlaceholder: 'Ketik judul atau nomor tugas, mis. #12',
  scopeLabel: 'Tampilan daftar',
  scopeMine: 'Tugas saya',
  scopeAll: 'Semua tugas',
  presetLabel: 'Saringan cepat',
  presetAll: 'Semua',
  presetMine: 'Tugas saya',
  presetOverdue: 'Terlambat',
  statusLabel: 'Status tugas',
  statusActive: 'Aktif',
  statusTodo: 'Belum dikerjakan',
  statusDoing: 'Sedang dikerjakan',
  statusDone: 'Selesai',
  statusCanceled: 'Dibatalkan',
  dueLabel: 'Tenggat',
  dueAny: 'Semua tenggat',
  projectLabel: 'Proyek',
  projectAny: 'Semua proyek',
  personLabel: 'Orang yang mengerjakan',
  personAny: 'Siapa saja',
  personMe: 'Saya',
  personSearching: 'Mencari orang…',
  personNotFound: 'Tidak ada orang dengan nama itu di proyek Anda.',
  priorityLabel: 'Prioritas',
  priorityAny: 'Semua prioritas',
  sortLabel: 'Urutkan',
  sortDue: 'Tenggat terdekat',
  sortPriority: 'Prioritas tertinggi',
  sortUpdated: 'Terakhir diubah',
  sortCreated: 'Terakhir dibuat',
} as const;

/** The Tugas tab of a project (S2-14, P3 §2 Proyek ⑨). */
export const PROJECT_TAB_COPY = {
  title: 'Tugas proyek',
  create: NEW_TASK_LABEL,
  allTasks: 'Lihat semua tugas proyek',
} as const;

/** The task detail page (S2-12, P3 §2 Tugas ⑧⑨⑪). */
export const DETAIL_COPY = {
  back: 'Kembali',
  fallbackTitle: 'Detail Tugas',
  project: 'Proyek',
  kind: 'Jenis',
  assignee: 'Mengerjakan',
  noAssignee: 'Belum ada',
  due: 'Tenggat',
  noDue: 'Tanpa tenggat',
  phase: 'Tahapan',
  start: 'Mulai',
  creator: 'Dibuat oleh',
  // The account that created the task was removed (`created_by` is set null on delete).
  deletedUser: 'Pengguna dihapus',
  factsLabel: 'Rincian tugas',
  description: 'Deskripsi',
  noDescription: 'Belum ada deskripsi.',
  menuLabel: 'Aksi lain untuk tugas ini',
  edit: 'Ubah tugas',
  reopen: 'Buka lagi',
  uncancel: 'Pulihkan',
  // Undoes "Mulai kerjakan" only: the task goes back to Belum dikerjakan, nothing is lost.
  unstart: 'Batal mulai',
  // Canceling keeps the task, so the menu says so in plain words (deleting is DELETE_COPY).
  cancel: 'Batalkan tugas',
  cancelReason: 'Alasan dibatalkan',
  cancelHint:
    'Batalkan tugas — tugas tidak dihapus; tetap tercatat sebagai Dibatalkan dan bisa dipulihkan.',
} as const;

/** The reason dialogs of Batalkan and Buka lagi (P3 §2 Tugas ⑪). */
export const REASON_COPY = {
  noteRequired: 'Tuliskan alasannya agar tim paham.',
  cancelTitle: 'Batalkan tugas',
  cancelDescription:
    'Tugas tidak dihapus. Tugas tetap tercatat sebagai Dibatalkan dan bisa dipulihkan.',
  cancelConfirm: 'Batalkan tugas',
  reopenTitle: 'Buka lagi tugas',
  reopenDescription: 'Tugas kembali ke Sedang dikerjakan. Tim akan membaca alasan Anda.',
  reopenConfirm: 'Buka lagi',
} as const;

/** The five cancel reasons; "Lainnya" needs a note (server `CANCEL_NOTE_REQUIRED`). */
export const CANCEL_CATEGORY_LABELS: Record<TaskCancelCategory, string> = {
  duplicate: 'Tugas dobel',
  not_needed: 'Tidak diperlukan lagi',
  out_of_scope: 'Bukan bagian proyek ini',
  created_by_mistake: 'Salah dibuat',
  other: 'Lainnya',
};
