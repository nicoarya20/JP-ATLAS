/** Indonesian copy for smaller project parts: attention chip, Gantt plan legend, create chooser, history, edit form, ready-to-close. Source dictionary. */
const LEAD = 'Pengelola utama';

export const projectPartsId = {
  /** Words of the "Perlu perhatian" filter of the project list (chip and its own empty state). */
  attention: {
    chip: 'Perlu perhatian',
    hint: 'Hanya proyek berjalan yang berisiko atau terlambat',
    emptyTitle: 'Tidak ada proyek yang perlu perhatian.',
    emptyBody: 'Semua berjalan lancar.',
  },

  /** Words of the stages (tahap) and milestones (tonggak) drawn on the project timeline. */

  ganttPlan: {
    status: {
      not_started: 'belum mulai',
      in_progress: 'sedang berjalan',
      done: 'selesai',
    },
    stage: (name: string, from: string, to: string, status: string) =>
      `Tahap ${name}: ${from} sampai ${to} (${status})`,
    milestoneReached: (title: string, date: string) => `Tonggak ${title}: ${date} (tercapai)`,
    milestoneOpen: (title: string, date: string) => `Tonggak ${title}: ${date} (belum tercapai)`,
    legendTitle: 'Arti tahap dan tonggak',
    legendWhere: 'Tahap ada di dalam batang proyek, tonggak di atasnya.',
    legendStage: {
      done: 'Tahap selesai',
      in_progress: 'Tahap sedang berjalan',
      not_started: 'Tahap belum mulai',
    },
    legendMilestoneReached: 'Tonggak tercapai',
    legendMilestoneOpen: 'Tonggak belum tercapai',
  },

  /** Copy of the "how do you want to start?" screen that comes before the project form (flow ②). */
  chooser: {
    title: 'Buat proyek baru',
    description: 'Pilih cara memulai. Semua isian bisa diubah nanti.',
    back: 'Kembali ke daftar proyek',
    backToChooser: 'Kembali ke pilihan cara',
    recommended: 'Disarankan',
    choose: 'Pilih',
    /** Shown on the story card (and on `?cara=cerita`) when the server has no AI provider key. */
    storyDisabled: 'Ceritakan proyeknya belum diaktifkan oleh pengelola aplikasi.',
    storyDisabledHint: 'Buat proyeknya lewat formulir atau dari template.',
    unavailable: 'Belum tersedia',
    toForm: 'Isi form sendiri',
    form: {
      title: 'Isi form sendiri',
      body: 'Isi data proyek langsung lewat formulir. Hanya nama yang wajib.',
      note: 'Cocok bila Anda sudah tahu apa yang dibutuhkan.',
    },
    story: {
      title: 'Ceritakan proyeknya',
      body: 'Ceritakan proyek seperti bercerita ke teman. AI menyusun tahapan dan tugas yang Anda sebut, dan mengusulkan orang yang disebut sebagai anggota.',
      note: 'AI tidak menambah tugas yang tidak Anda sebut. Anda memeriksa draf sebelum proyek dibuat.',
    },
    template: {
      title: 'Pakai template',
      body: 'Mulai dari struktur proyek yang pernah dibuat.',
      note: 'Cocok untuk proyek yang mirip dengan sebelumnya.',
    },
  },

  /** Words of the full activity history of a project (H-B12). */
  history: {
    title: 'Riwayat aktivitas',
    description: 'Semua perubahan pada proyek ini dan tugas-tugasnya, yang terbaru di atas.',
    filterLabel: 'Saring aktivitas',
    kinds: { semua: 'Semua', proyek: 'Proyek & tahapan', tugas: 'Tugas', anggota: 'Anggota' },
    colWhat: 'Aktivitas',
    colWho: 'Oleh',
    colWhen: 'Waktu',
    empty: 'Belum ada aktivitas.',
    emptyHint: 'Perubahan pada proyek ini akan tercatat di sini.',
    emptyFiltered: 'Belum ada aktivitas jenis ini.',
    emptyFilteredHint: 'Pilih "Semua" untuk melihat aktivitas lain di proyek ini.',
    showAll: 'Tampilkan semua',
    more: 'Muat lebih banyak',
    failed: 'Aktivitas lama belum bisa dimuat. Coba lagi.',
    retry: 'Coba lagi',
    unknownActor: 'Seseorang',
    /** Link on a task row to the task it is about. */
    openTask: (n: number) => `Buka tugas #${n}`,
    /** Link at the foot of the "Aktivitas terakhir" card on Ringkasan. */
    seeAll: 'Lihat semua aktivitas',
  },

  /** Indonesian copy for "Ubah proyek" (S1-13); the shared field labels stay in `FORM_COPY`. */

  edit: {
    title: 'Ubah proyek',
    description:
      'Ubah nama, deskripsi, prioritas, tanggal, status, atau Pengelola utama proyek ini.',
    forbidden: 'Hanya pengelola proyek ini dan Admin yang boleh mengubah proyek.',
    status: 'Status',
    statusHint: 'Status boleh dipindah ke mana saja, termasuk dari Selesai kembali ke Berjalan.',
    leadHint: `Hanya Pengelola proyek ini yang bisa dijadikan ${LEAD}. Tambahkan Pengelola di tab Anggota.`,
    submit: 'Simpan perubahan',
    dueLocked:
      'Tenggat yang sudah terisi hanya bisa diubah lewat Perpanjang tenggat, agar tercatat.',
    dueLockedClosed:
      'Proyek yang sudah selesai atau dibatalkan tidak bisa diperpanjang tenggatnya.',
  },

  /** "Siap ditutup" (H-I5): a running project whose every task is done. */
  ready: {
    hint: 'Semua tugas selesai — tandai proyek Selesai',
    action: 'Tandai Selesai',
    confirmTitle: (name: string) => `Tandai proyek '${name}' Selesai?`,
    confirmBody:
      'Proyek akan berstatus Selesai dan tidak lagi dinilai terlambat. Status bisa diubah lagi lewat Ubah proyek.',
    label: 'Siap ditutup',
  },

  /** One line per reason a running project is not on track; the server joins them with ", ". */
  conditionReason: {
    pastDue: (days: number) => `tenggat lewat ${days} hari`,
    importantOverdue: (count: number) => `${count} tugas penting terlambat`,
    milestoneOverdue: (count: number) => `${count} milestone terlewat`,
    overdueRatio: (late: number, active: number) => `${late} dari ${active} tugas aktif terlambat`,
  },

  /** Sentences of the project activity feed (built on the server): the part after the actor's name. */
  activityText: {
    someone: 'Seseorang',
    someoneElse: 'seorang anggota',
    deletedSuffix: '(akun dihapus)',
    // `2026-10-15` is shown as "15 Okt" / "15 Oct"; the year is added only when two dates differ in year.
    shortDate: (day: number, monthIndex: number, year: string | null) =>
      `${day} ${['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][monthIndex] ?? ''}${year ? ` ${year}` : ''}`,
    created: 'membuat proyek ini',
    updated: 'mengubah keterangan proyek',
    statusChanged: 'mengubah status proyek',
    statusChangedTo: (status: string) => `mengubah status proyek menjadi ${status}`,
    leadChanged: (who: string) => `menjadikan ${who} sebagai Pengelola utama`,
    trashed: 'memindahkan proyek ke Sampah',
    restored: 'memulihkan proyek dari Sampah',
    memberAdded: (who: string) => `menambahkan ${who} ke proyek`,
    memberAddedAs: (who: string, role: string) => `menambahkan ${who} ke proyek sebagai ${role}`,
    memberRoleChanged: (who: string) => `mengubah peran ${who}`,
    memberRoleChangedTo: (who: string, role: string) => `mengubah peran ${who} menjadi ${role}`,
    memberRemoved: (who: string) => `mengeluarkan ${who} dari proyek`,
    deadlineExtended: (from: string, to: string) => `memperpanjang tenggat ${from} → ${to}`,
    conditionOverridden: 'mengatur kondisi proyek secara manual',
    conditionOverriddenTo: (level: string) =>
      `mengatur kondisi proyek secara manual menjadi ${level}`,
    conditionCleared: 'menghapus kondisi manual proyek',
    changedProject: 'mengubah proyek',
    phase: 'fase',
    milestone: 'milestone',
    plan: {
      created: (w: string) => `menambahkan ${w}`,
      added: (w: string) => `menambahkan ${w}`,
      updated: (w: string) => `mengubah ${w}`,
      moved: (w: string) => `memindahkan ${w}`,
      reordered: (w: string) => `mengurutkan ulang ${w}`,
      deleted: (w: string) => `menghapus ${w}`,
      removed: (w: string) => `menghapus ${w}`,
      started: (w: string) => `memulai ${w}`,
      finished: (w: string) => `menyelesaikan ${w}`,
      reached: (w: string) => `menandai ${w} sudah tercapai`,
      unreached: (w: string) => `membatalkan tanda tercapai pada ${w}`,
    },
  },

  /** Answers of the deadline and condition-override writes; each says what to do next. */
  deadlineServer: {
    NOT_LATER: 'Tenggat baru harus lebih lambat dari tenggat sekarang. Pilih tanggal setelahnya.',
    NO_DEADLINE: 'Proyek ini belum punya tenggat. Isi tenggatnya lewat ubah proyek dulu.',
    PROJECT_CLOSED:
      'Proyek yang sudah selesai atau dibatalkan tidak bisa diperpanjang. Ubah statusnya dulu.',
    NOT_ACTIVE: 'Kondisi manual hanya bisa dipasang pada proyek yang sedang berjalan.',
  },
} as const;
