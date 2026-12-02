/** Copy of the Trash page, "Hapus proyek" and "Hapus permanen". Source dictionary (Indonesian); `trash.en.ts` mirrors it. */
export const trashId = {
  page: {
    title: 'Sampah',
    description: (days: number) => `Yang dihapus disimpan ${days} hari, lalu hilang selamanya`,
    tabsLabel: 'Jenis item di Sampah',
    summary: (items: number, days: number) =>
      `${items} item · dihapus otomatis setelah ${days} hari`,
    loadFailed: 'Gagal memuat Sampah',
    more: 'Tampilkan lebih banyak',
  },
  /** Empty state per tab; an empty "Semua" says what the Trash is for. */
  empty: {
    all: {
      title: 'Sampah kosong',
      description: (days: number) =>
        `Proyek, tugas, dan acara yang dihapus muncul di sini dan masih bisa dipulihkan selama ${days} hari.`,
    },
    project: {
      title: 'Tidak ada proyek di Sampah',
      description: 'Proyek yang dihapus muncul di sini.',
    },
    task: {
      title: 'Tidak ada tugas di Sampah',
      description: 'Tugas yang dihapus muncul di sini dan masih bisa dipulihkan.',
    },
    event: {
      title: 'Tidak ada acara di Sampah',
      description: 'Acara yang dihapus muncul di sini dan masih bisa dipulihkan.',
    },
  },
  /** A task or event whose project is in the Trash waits for it. */
  blocked: {
    restoreFirst: 'Pulihkan proyeknya dulu.',
    viewProject: 'Lihat proyeknya',
    askManager: 'Proyeknya ada di Sampah. Minta pengelola proyek memulihkannya dulu.',
  },
  row: { restore: 'Pulihkan' },
  /** Toasts of "Pulihkan" and "Hapus proyek". */
  action: {
    restored: (name: string, tasks: number) =>
      `Proyek "${name}" dipulihkan bersama ${tasks} tugas.`,
    restoreFailed: 'Gagal memulihkan proyek',
    eventRestored: (title: string) => `Acara "${title}" dipulihkan.`,
    eventRestoreFailed: 'Gagal memulihkan acara',
    trashed: (name: string) => `Proyek "${name}" dipindah ke Sampah.`,
    trashFailed: 'Gagal menghapus proyek',
  },
  /** T2 dialog of "Hapus proyek": names the project, the tasks that go with it and the restore limit. */
  confirm: {
    menuItem: 'Hapus proyek',
    title: (name: string) => `Hapus proyek "${name}"?`,
    body: (tasks: number, until: string) =>
      `${tasks > 0 ? `${tasks} tugas di dalamnya ikut dipindah ke Sampah. ` : ''}Proyek ini bisa dipulihkan dari halaman Sampah sampai ${until}.`,
    confirmLabel: 'Hapus proyek',
  },
  /** "Hapus permanen" (T3): the impact per kind, the name typed back and the toasts. */
  purge: {
    button: 'Hapus permanen',
    title: (kind: string, name: string) => `Hapus permanen ${kind} "${name}"?`,
    impactProject: (tasks: number, events: number) =>
      `Proyek ini akan dihapus permanen beserta ${tasks} tugas dan ${events} acara di dalamnya.`,
    impactTask: 'Tugas ini beserta komentar, checklist, dan riwayatnya akan dihapus permanen.',
    impactEvent: 'Acara ini beserta peserta dan catatannya akan dihapus permanen.',
    irreversible: 'Tindakan ini tidak bisa dibatalkan dan datanya tidak bisa dipulihkan lagi.',
    typeName: 'Ketik namanya persis untuk memastikan:',
    inputLabel: 'Nama item',
    confirm: 'Hapus permanen',
    done: (name: string) => `"${name}" dihapus permanen dari Sampah.`,
    failed: 'Gagal menghapus permanen',
  },
  /** Tab names, kind chips and the card's info line (`lib/trash-view.ts`). */
  view: {
    tabs: { all: 'Semua', project: 'Proyek', task: 'Tugas', event: 'Acara' },
    kinds: { project: 'Proyek', task: 'Tugas', event: 'Acara' },
    noProject: 'Tanpa proyek',
    inTrash: '(ada di Sampah)',
    deletedBy: (name: string) => `Dihapus oleh ${name}`,
    deleterGone: 'Dihapus oleh akun yang sudah tidak ada',
    daysLeft: (n: number) => `Sisa ${n} hari`,
    cascade: (tasks: number, events: number) => `Termasuk ${tasks} tugas dan ${events} acara`,
    project: (name: string) => `Proyek ${name}`,
    restore: (what: string) => `Pulihkan ${what}`,
    purge: (what: string) => `Hapus permanen ${what}`,
  },
  meta: { title: 'Sampah' },
} as const;
