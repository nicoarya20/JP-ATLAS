/** Indonesian wording of the task detail body (S2-13): steps, the comment box, the timeline and the overdue-help comment. */
import type { ReleaseReason } from '@server/task/task-release.write';

export const taskBodyId = {
  checklist: {
    title: 'Langkah-langkah',
    progress: (done: number, total: number) => `${done}/${total}`,
    progressLabel: (done: number, total: number) => `${done} dari ${total} langkah sudah selesai`,
    empty: 'Belum ada langkah. Pecah pekerjaan ini jadi langkah kecil agar mudah dipantau.',
    emptyReadOnly: 'Belum ada langkah untuk tugas ini.',
    inputLabel: 'Langkah baru',
    inputPlaceholder: 'Tulis langkah, mis. "Pesan keramik"',
    add: 'Tambah langkah',
    full: (max: number) => `Satu tugas paling banyak punya ${max} langkah.`,
    toggleLabel: (text: string) => `Tandai langkah "${text}"`,
    edit: 'Ubah teks langkah',
    save: 'Simpan teks',
    cancel: 'Batal',
    remove: 'Hapus langkah',
    removeTitle: (text: string) => `Hapus langkah "${text}"?`,
    removeBody: 'Data ini akan dihapus permanen.',
    addFailed: 'Gagal menambah langkah',
    changeFailed: 'Gagal mengubah langkah',
    removeFailed: 'Gagal menghapus langkah',
    removed: 'Langkah dihapus.',
  },
  timeline: {
    title: 'Obrolan & riwayat',
    loading: 'Memuat obrolan dan riwayat…',
    loadFailed: 'Obrolan dan riwayat belum bisa dimuat. Coba lagi.',
    retry: 'Coba lagi',
    empty: 'Belum ada obrolan. Tulis komentar pertama untuk tim.',
    more: 'Muat lebih lama',
    edited: 'diubah',
    editComment: 'Ubah komentar',
    saveComment: 'Simpan komentar',
    cancel: 'Batal',
    deleteComment: 'Hapus komentar',
    deleteTitle: 'Hapus komentar ini?',
    deleteBody: 'Data ini akan dihapus permanen.',
    moderateDeleteBody: (name: string) =>
      `Komentar dari ${name} akan dihapus permanen untuk semua orang. Riwayat mencatat penghapusannya.`,
    deleted: 'Komentar dihapus.',
    editFailed: 'Gagal mengubah komentar',
    deleteFailed: 'Gagal menghapus komentar',
    commentMenu: 'Aksi lain untuk komentar ini',
    by: (name: string) => name,
    /** Author shown on an entry whose account was removed; the server sends this Indonesian name with a null id. */
    formerMember: 'Mantan anggota',
  },
  comment: {
    label: 'Komentar',
    placeholder: 'Tulis komentar untuk tim…',
    submit: 'Kirim komentar',
    sent: 'Komentar terkirim.',
    failed: 'Gagal mengirim komentar',
    counter: (n: number, max: number) => `${n}/${max}`,
    closed: 'Tugas ini sudah dibatalkan, jadi komentar baru tidak bisa ditambahkan.',
  },
  /** One sentence per activity; names are not in the log, so the sentences stay impersonal about targets. */
  activity: {
    created: 'membuat tugas ini',
    createdFromMeeting: (title: string, confirmedBy: string) =>
      `membuat tugas ini dari rapat “${title}” (dikonfirmasi oleh ${confirmedBy})`,
    assignee_changed: 'mengganti penanggung jawab',
    due_date_changed: (from: string | null, to: string | null) =>
      `mengubah tenggat${from ? ` dari ${from}` : ''}${to ? ` ke ${to}` : ' (dikosongkan)'}`,
    priority_changed: (from: string | null, to: string | null) =>
      `mengubah prioritas${from ? ` dari ${from}` : ''}${to ? ` ke ${to}` : ''}`,
    phase_changed: (from: string | null, to: string | null) =>
      to
        ? `memindahkan tugas ke tahapan ${to}${from ? ` (dari ${from})` : ''}`
        : `mengeluarkan tugas dari tahapan${from ? ` ${from}` : ''}`,
    started: 'mulai mengerjakan tugas ini',
    unstarted: 'mengembalikan tugas ke belum dikerjakan',
    completed: 'menandai tugas selesai',
    reopened: 'membuka lagi tugas ini',
    canceled: 'membatalkan tugas ini',
    uncanceled: 'memulihkan tugas ini',
    'comment.delete': 'menghapus sebuah komentar',
    trashed: 'menghapus tugas ini ke Sampah',
    restored: 'memulihkan tugas ini dari Sampah',
    fallback: 'mengubah tugas ini',
    reason: (text: string) => `Alasan: ${text}`,
    /** Why the assignee was taken off by a membership change (TD-01), keyed by the payload `reason`. */
    released: {
      member_removed: 'Pengerjanya dikeluarkan dari proyek.',
      member_demoted: 'Pengerjanya kini Pemantau di proyek ini.',
    } satisfies Record<ReleaseReason, string> as Record<string, string | undefined>,
  },
  /** The comment "Minta bantuan" writes on an overdue task, in the requester's name (H-C10). */
  overdueHelp: {
    withDue: (due: string) =>
      `Saya butuh bantuan untuk tugas ini. Tenggatnya ${due} sudah lewat dan belum selesai.`,
    withoutDue: 'Saya butuh bantuan untuk tugas ini. Pekerjaannya belum selesai.',
  },
} as const;
