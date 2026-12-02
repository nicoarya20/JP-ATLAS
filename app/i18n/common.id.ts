/** Indonesian copy shared by every area: toasts, empty states, pagination, due dates, status labels, error pages. Source dictionary. */
export const commonId = {
  undo: 'Urungkan',
  cancel: 'Batal',
  emptyFiltered: {
    title: 'Tidak ada hasil yang cocok',
    hint: 'Coba ubah atau hapus filter, lalu cari lagi.',
    reset: 'Reset filter',
  },
  filter: {
    none: 'Belum ada filter aktif',
    active: (n: number) => `${n} filter aktif`,
  },
  pagination: {
    label: 'Halaman daftar',
    range: (first: number, last: number, total: number, noun: string) =>
      `${first}–${last} dari ${total} ${noun}`,
    page: (n: number) => `Halaman ${n}`,
    first: 'Halaman pertama',
    previous: 'Halaman sebelumnya',
    next: 'Halaman berikutnya',
    last: 'Halaman terakhir',
  },
  viewToggle: 'Pilih tampilan',
  members: {
    none: 'Belum ada anggota',
    others: (n: number) => `${n} anggota lainnya`,
  },
  reason: {
    pickOne: 'Pilih salah satu alasan.',
    noteFor: (choice: string) => `Tulis catatan untuk "${choice}".`,
    writeReason: 'Tulis alasannya dulu.',
    reasonLabel: 'Alasan',
    quickLabel: 'Alasan cepat',
    note: 'Catatan',
    noteOptional: 'Catatan (boleh dikosongkan)',
  },
  unsaved: {
    title: 'Buang perubahan?',
    body: 'Perubahan yang belum disimpan akan hilang dan tidak bisa dikembalikan.',
    discard: 'Buang perubahan',
    stay: 'Lanjut mengisi',
  },
  progress: {
    noTasks: 'Belum ada tugas',
    doneOf: (done: number, total: number) => `${done} dari ${total} tugas selesai`,
    aria: (percent: number) => `Progres tugas ${percent}%`,
  },
  due: {
    today: 'hari ini',
    tomorrow: 'besok',
    later: (days: number) => `${days} hari lagi`,
    late: (days: number) => `terlambat ${days} hari`,
  },
  time: {
    justNow: 'baru saja',
    unknown: 'Tidak diketahui',
    local: 'Lokal',
    unrecognized: 'Tidak dikenali',
  },
  device: { desktop: 'Desktop', mobile: 'Mobile', tablet: 'Tablet', bot: 'Bot' },
  taskStatus: {
    todo: 'Belum dikerjakan',
    in_progress: 'Sedang dikerjakan',
    in_review: 'Menunggu diperiksa',
    done: 'Selesai',
    canceled: 'Dibatalkan',
  },
  projectStatus: {
    draft: 'Draf',
    active: 'Berjalan',
    on_hold: 'Ditunda',
    completed: 'Selesai',
    canceled: 'Dibatalkan',
  },
  priority: { low: 'Rendah', medium: 'Sedang', high: 'Tinggi', critical: 'Kritis' },
  condition: { on_track: 'Lancar', at_risk: 'Perlu perhatian', off_track: 'Terlambat' },
  taskLabel: {
    overdue: 'Terlambat',
    awaiting_my_review: 'Menunggu diperiksa saya',
    blocked: 'Tertahan',
    stale: 'Mandek',
    reopened: 'Dibuka lagi',
  },
  frame: {
    roleTooltip: (role: string) => `Role: ${role}`,
    maintenanceTitle: 'Mode maintenance aktif',
    maintenanceBody:
      'Pengunjung biasa melihat halaman pemeliharaan. Anda tetap bisa memakai konsol.',
    maintenanceLink: 'Matikan di Settings',
  },
  errorPage: {
    back: 'Kembali',
    reload: 'Muat ulang',
    signIn: 'Masuk',
    home: 'Ke beranda',
    toApp: 'Ke app',
    techDetail: 'Detail teknis (hanya di development)',
    help: 'Butuh bantuan? Masuk ke akun Anda lalu hubungi admin lewat halaman profil.',
    kinds: {
      'not-found': {
        title: 'Halaman tidak ditemukan',
        description: 'Alamat yang Anda buka tidak ada, sudah dipindahkan, atau salah ketik.',
        hint: 'Periksa kembali alamatnya atau kembali ke halaman sebelumnya.',
      },
      forbidden: {
        title: 'Akses ditolak',
        description: 'Akun Anda tidak punya izin untuk membuka halaman ini.',
        hint: 'Masuk dengan akun yang berhak, atau minta admin menaikkan role Anda.',
      },
      unauthorized: {
        title: 'Perlu masuk',
        description: 'Sesi Anda sudah berakhir atau Anda belum masuk.',
        hint: 'Masuk lagi untuk melanjutkan.',
      },
      server: {
        title: 'Terjadi kesalahan',
        description: 'Ada yang salah saat memuat halaman ini. Kesalahannya sudah kami catat.',
        hint: 'Muat ulang halaman. Bila terus terjadi, laporkan dengan kode referensi di bawah.',
      },
      unavailable: {
        title: 'Layanan sementara tidak tersedia',
        description: 'Server sedang sibuk atau dalam pemeliharaan.',
        hint: 'Coba lagi beberapa saat lagi.',
      },
      other: {
        title: 'Permintaan tidak bisa diproses',
        description: 'Server menolak permintaan ini.',
        hint: 'Kembali ke halaman sebelumnya dan coba lagi.',
      },
    },
  },
} as const;
