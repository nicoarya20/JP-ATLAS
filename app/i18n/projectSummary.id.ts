/** Indonesian copy for the project Ringkasan additions: extend deadline, condition override, phases, activity. Source dictionary. */
export const projectSummaryId = {
  /** Indonesian copy for the project summary additions (S5a UI-06): extend deadline, condition, phases, activity. */

  extendCategory: {
    scope_change: 'Perubahan cakupan',
    dependency: 'Menunggu pihak lain',
    resource: 'Kekurangan sumber daya',
    other: 'Lainnya',
  },

  extend: {
    open: 'Perpanjang tenggat',
    title: 'Perpanjang tenggat',
    current: 'Tenggat sekarang',
    newDate: 'Tenggat baru',
    datePlaceholder: 'Pilih atau ketik tanggal',
    quickLabel: 'Tambah cepat dari tenggat sekarang',
    quick: { w1: '+1 minggu', w2: '+2 minggu', m1: '+1 bulan' },
    category: 'Kenapa diperpanjang?',
    categoryPlaceholder: 'Pilih alasan',
    reason: 'Penjelasan',
    reasonHint: 'Tulis singkat agar tim paham. Alasan ini tersimpan di riwayat.',
    counter: (used: number, max: number) => `${used} dari ${max} huruf`,
    submit: 'Perpanjang tenggat',
    cancel: 'Batal',
    saved: (date: string) => `Tenggat diperpanjang menjadi ${date}.`,
    failed: 'Gagal memperpanjang tenggat',
    needDate: 'Pilih tenggat baru yang lebih lambat dari tenggat sekarang.',
    notLater: 'Tenggat baru harus setelah tenggat sekarang.',
    needCategory: 'Pilih alasan perpanjangan dulu.',
    needReason: 'Tulis penjelasannya dulu agar tim paham.',
    tooLong: (max: number) => `Penjelasan terlalu panjang. Maksimal ${max} huruf.`,
  },

  badge: {
    label: (n: number) => `Diperpanjang ×${n}`,
    title: 'Riwayat perpanjangan tenggat',
    empty: 'Belum ada riwayat perpanjangan.',
    loading: 'Memuat riwayat…',
    failed: 'Riwayat belum bisa dimuat. Coba lagi.',
    retry: 'Coba lagi',
    move: (from: string, to: string) => `${from} → ${to}`,
    by: (name: string | null) => (name ? `oleh ${name}` : 'oleh akun yang sudah dihapus'),
    more: (shown: number, total: number) => `Menampilkan ${shown} dari ${total} perpanjangan.`,
  },

  override: {
    menuSet: 'Atur kondisi',
    menuClear: 'Hapus penimpaan kondisi',
    title: 'Atur kondisi proyek',
    intro: 'Kondisi ini menggantikan kondisi otomatis sampai Anda menghapusnya.',
    condition: 'Kondisi',
    reason: 'Alasan',
    reasonHint: 'Alasan ini tampil di bawah judul proyek.',
    expires: 'Berlaku sampai (boleh dikosongkan)',
    expiresHint: 'Kosong berarti berlaku sampai dihapus sendiri.',
    datePlaceholder: 'Pilih atau ketik tanggal',
    cancel: 'Batal',
    submit: 'Pasang kondisi',
    saved: 'Kondisi proyek dipasang.',
    failed: 'Gagal memasang kondisi',
    needCondition: 'Pilih kondisi yang ingin dipasang.',
    needReason: 'Tulis alasannya dulu agar tim paham.',
    pastEnd: 'Tanggal berakhir tidak boleh sebelum hari ini.',
    counter: (used: number, max: number) => `${used} dari ${max} huruf`,
    tooLong: (max: number) => `Alasan terlalu panjang. Maksimal ${max} huruf.`,
    clearTitle: 'Hapus kondisi manual?',
    clearBody: 'Kondisi proyek kembali dihitung otomatis dari tugas dan milestone.',
    clearConfirm: 'Hapus penimpaan',
    cleared: 'Kondisi manual dihapus.',
    clearFailed: 'Gagal menghapus kondisi manual',
    badge: (by: string | null) =>
      by ? `Kondisi diatur manual oleh ${by}` : 'Kondisi diatur manual',
  },

  reasonLine: { why: 'Kenapa' },

  phaseStatus: {
    done: 'Selesai',
    in_progress: 'Sekarang',
    not_started: 'Akan datang',
  },

  nextPhase: {
    title: 'Tahapan & milestone berikutnya',
    stepperLabel: 'Urutan tahapan',
    now: (name: string, percent: number | null) =>
      percent === null ? `Sekarang: ${name}` : `Sekarang: ${name} · ${percent}%`,
    noCurrent: 'Belum ada tahapan yang sedang berjalan.',
    allDone: 'Semua tahapan sudah selesai.',
    milestoneLabel: 'Milestone berikutnya',
    noMilestone: 'Tidak ada milestone yang menunggu.',
    seeAll: 'Lihat semua tahapan →',
    empty: 'Belum ada tahapan.',
    emptyHint: 'Bagi proyek menjadi tahapan agar kemajuannya mudah dilihat.',
    addPhases: 'Atur tahapan',
  },

  activity: {
    title: 'Aktivitas terakhir',
    empty: 'Belum ada aktivitas.',
    emptyHint: 'Perubahan pada proyek ini akan tercatat di sini.',
    more: 'Muat lebih banyak',
    failed: 'Aktivitas belum bisa dimuat. Coba lagi.',
    retry: 'Coba lagi',
    unknownActor: 'Seseorang',
  },

  /** Plain wording per refusal code of the deadline and condition routes; the server texts mention other screens. */
  deadlineError: {
    NOT_LATER: 'Tenggat baru harus lebih lambat dari tenggat sekarang.',
    NO_DEADLINE: 'Proyek ini belum punya tenggat. Isi tenggatnya lewat "Ubah proyek" dulu.',
    PROJECT_CLOSED: 'Proyek yang sudah selesai atau dibatalkan tidak bisa diperpanjang.',
    NOT_ACTIVE: 'Kondisi manual hanya bisa dipasang pada proyek yang sedang berjalan.',
    REASON_REQUIRED: 'Tuliskan alasannya agar tim paham.',
    notAllowed: 'Hanya pengelola proyek ini yang boleh melakukan ini.',
  },
} as const;
