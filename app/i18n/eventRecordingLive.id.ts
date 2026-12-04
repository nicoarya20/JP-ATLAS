/** Copy of "Rekam rapat" (live meeting recording), speaker labels, renaming and playback. Source dictionary (Indonesian); `eventRecordingLive.en.ts` mirrors it key for key. */
export const eventRecordingLiveId = {
  button: 'Rekam rapat',
  title: 'Rekam rapat',
  close: 'Tutup',
  consent: {
    body: 'Suara rapat direkam dari mikrofon perangkat ini dan dikirim ke layanan suara-ke-teks. Teksnya muncul setelah rapat selesai.',
    tick: 'Peserta sudah diberi tahu rapat ini direkam',
    hint: 'Centang dulu sebelum mulai merekam.',
    start: 'Mulai merekam',
  },
  permission: {
    asking: 'Izinkan akses mikrofon di browser untuk mulai merekam.',
    denied:
      'Akses mikrofon ditolak. Izinkan mikrofon untuk situs ini di pengaturan browser, lalu coba lagi.',
    unsupported:
      'Browser ini tidak bisa merekam suara. Pakai Chrome, Edge, Firefox, atau Safari versi terbaru.',
    retry: 'Coba lagi',
  },
  recording: {
    live: 'Sedang merekam',
    unsent: (n: number) => `${n} bagian belum terkirim`,
    allSent: 'Semua bagian terkirim',
    keepOpen: 'Biarkan halaman ini terbuka dan layar menyala sampai rapat selesai.',
    stop: 'Selesai merekam',
    cancel: 'Batalkan',
    maxReached: 'Rekaman berhenti otomatis setelah 3 jam.',
    pause: 'Jeda',
    resume: 'Lanjutkan',
    paused: 'Dijeda',
    minimize: 'Kecilkan',
    keepTab: 'Kamu bisa pindah menu; biarkan tab ini tetap terbuka sampai rapat selesai.',
  },
  wakeLock: {
    unsupported:
      'Perangkat ini tidak bisa menjaga layar tetap menyala. Atur layar agar tidak mati sendiri selama rapat, atau perekaman bisa terhenti.',
    hidden:
      'Tab ini sempat disembunyikan. Di beberapa ponsel perekaman berhenti saat tab tidak terlihat; periksa waktu rekamannya.',
  },
  stopConfirm: {
    title: 'Selesai merekam?',
    body: 'Perekaman berhenti dan rekaman diubah jadi teks. Rekaman yang sudah selesai tidak bisa dilanjutkan.',
    confirm: 'Selesai merekam',
  },
  cancelConfirm: {
    title: 'Batalkan rekaman ini?',
    body: 'Rekaman rapat ini akan dihapus permanen, termasuk bagian yang sudah terkirim.',
    confirm: 'Hapus rekaman',
  },
  cancelled: 'Rekaman dibatalkan dan dihapus.',
  cancelFailed: 'Gagal membatalkan rekaman. Coba lagi.',
  sending: {
    title: 'Mengirim sisa rekaman…',
    body: (n: number) => `${n} bagian lagi. Jangan tutup halaman ini.`,
    halted: 'Sebagian rekaman ditolak server, jadi rekaman belum bisa diselesaikan.',
    retry: 'Kirim lagi',
  },
  gaps: {
    title: 'Ada bagian rekaman yang hilang',
    body: (pieces: number, parts: number) =>
      `${pieces} potongan teks dan ${parts} potongan suara tidak sampai ke server dan tidak tersimpan di perangkat ini.`,
    finish: 'Selesaikan tanpa bagian itu',
    confirmTitle: 'Selesaikan tanpa bagian yang hilang?',
    confirmBody:
      'Teks dan rekaman akan berlubang di bagian yang hilang. Bagian itu tidak bisa dikirim lagi.',
    confirm: 'Selesaikan',
  },
  processing: {
    title: 'Rekaman sedang diubah jadi teks',
    body: 'Teksnya disisipkan ke notulensi setelah selesai. Anda boleh menutup jendela ini.',
  },
  resume: {
    title: 'Ada rekaman yang belum selesai',
    body: (n: number) =>
      `${n} bagian dari rekaman sebelumnya belum terkirim. Kirim sekarang supaya rekaman itu bisa diubah jadi teks.`,
    send: 'Kirim dan selesaikan',
    discard: 'Buang rekaman',
  },
  orphan:
    'Rekaman rapat Anda dari tab atau perangkat lain belum selesai. Selesaikan di sana, selesaikan di sini dengan bagian yang sudah terkirim, atau buang rekaman itu untuk mulai merekam baru.',
  orphanFinish: {
    button: 'Selesaikan dengan yang sudah terkirim',
    title: 'Selesaikan dengan yang sudah terkirim?',
    body: 'Rekaman diubah jadi teks hanya dari bagian yang sudah sampai ke server. Bagian yang masih tersimpan di tab atau perangkat lain tidak ikut.',
    confirm: 'Selesaikan',
  },
  skipRefused: {
    button: 'Selesaikan tanpa bagian yang ditolak',
    title: 'Selesaikan tanpa bagian yang ditolak?',
    body: 'Satu bagian rekaman ditolak server dan akan dihapus dari perangkat ini. Suara dan teks bagian itu tidak ada di hasil rekaman.',
    confirm: 'Selesaikan tanpa bagian itu',
  },
  failedTitle: 'Rekaman gagal',
  /** Shown under the button while the speakers of a finished recording are told apart. */
  separating: 'Teks sudah jadi; sedang memisahkan pembicara…',
  /** Default label of an unnamed speaker, followed by its number. */
  speakerDefault: 'Pembicara',
  badges: {
    interrupted: 'Terputus',
    separating: 'Memisahkan pembicara',
    speakersFailed: 'Pembicara tidak terpisah',
  },
  showAll: 'Tampilkan semua',
  showLess: 'Sembunyikan',
  player: 'Putar rekaman',
  speakers: {
    open: 'Ubah nama pembicara',
    title: 'Nama pembicara',
    hint: 'Pilih peserta atau ketik nama. Kosongkan untuk memakai label bawaan.',
    nameLabel: (label: string) => `Nama untuk ${label}`,
    play: (label: string) => `Putar ucapan ${label}`,
    save: 'Simpan nama',
    saved: 'Nama pembicara disimpan.',
    saveFailed: 'Gagal menyimpan nama pembicara',
    empty: 'Tidak ada ucapan di rekaman ini.',
    loadFailed: 'Gagal memuat ucapan pembicara. Coba lagi.',
  },
  dock: {
    label: 'Perekaman rapat',
    expand: 'Buka perekaman',
    openNotes: 'Buka catatan',
    sending: 'Mengirim…',
    halted: 'Pengiriman terhenti. Buka perekaman untuk memperbaikinya.',
    skip: 'Lewati bagian yang ditolak',
  },
  busyElsewhere: (title: string) => `Sedang merekam di "${title}"`,
  showRecording: 'Tampilkan perekaman',
  tabPrefix: '● Merekam — ',
  leave: {
    title: 'Perekaman masih berjalan',
    body: 'Perekaman dihentikan dan dikirim sekarang, lalu diubah jadi teks. Rekaman yang sudah selesai tidak bisa dilanjutkan.',
    bodySignOut:
      'Perekaman dihentikan dan dikirim dulu sebelum kamu keluar. Rekaman yang sudah selesai tidak bisa dilanjutkan.',
    confirm: 'Hentikan dan kirim',
    cancel: 'Lanjut merekam',
  },
  finished: {
    message: 'Rekaman selesai, transkripsi sedang diproses.',
    open: 'Buka catatan',
  },
  ready: (title: string) => `Transkrip rapat "${title}" sudah siap.`,
  readyFailed: (title: string) => `Transkrip rapat "${title}" gagal dibuat.`,
};
