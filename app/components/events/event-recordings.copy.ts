/** Indonesian copy of the "Unggah rekaman ✦" flow (05-events #7b): upload, transcribe, list. */
export const RECORDING_COPY = {
  button: 'Unggah rekaman ✦',
  modalTitle: 'Unggah rekaman rapat',
  consent: 'Peserta sudah diberi tahu rapat ini direkam',
  consentHint: 'Centang dulu sebelum memilih berkas.',
  pickFile: 'Pilih rekaman',
  formats: 'mp3, m4a, wav, webm, ogg, atau flac · maksimal 25 MB (±50 menit mp3)',
  sentToAi: 'Rekaman dikirim ke layanan suara-ke-teks untuk diubah jadi teks.',
  tooLarge: (mb: string) =>
    `Rekaman ${mb} MB melebihi batas 25 MB. Potong rekamannya atau kecilkan kualitasnya, lalu pilih lagi.`,
  uploading: (pct: number) => `Mengunggah… ${pct}%`,
  processing: 'Sedang mengubah rekaman jadi teks… Anda boleh meninggalkan halaman ini.',
  close: 'Tutup',
  inserted: 'Rekaman sudah jadi teks. Periksa lalu simpan.',
  tooLongTitle: 'Teks rekaman tidak muat di notulensi',
  tooLong: (limit: string) =>
    `Menyisipkan teks rekaman membuat notulensi melebihi ${limit} karakter. Teksnya tetap tersimpan di daftar rekaman; sisipkan nanti setelah notulensi dirapikan.`,
  failedTitle: 'Rekaman gagal diubah jadi teks',
  stale:
    'Pengubahan teks memakan waktu terlalu lama dan tampaknya terhenti. Coba lagi dengan rekaman yang sama.',
  retry: 'Coba lagi',
  retryStarted: 'Rekaman diproses ulang.',
  retryFailed: 'Gagal memproses ulang',
  rawGone:
    'Berkas rekaman sudah dihapus otomatis setelah 30 hari, jadi tidak bisa diproses ulang. Unggah rekamannya lagi.',
  uploadFailed: 'Gagal mengunggah rekaman',
  title: 'Rekaman rapat',
  at: (time: string) => `Rekaman ${time}`,
  status: { pending: 'Sedang diubah', done: 'Sudah jadi teks', failed: 'Gagal' },
  noTranscript: 'Belum ada teks dari rekaman ini.',
  insert: 'Sisipkan',
  delete: 'Hapus',
  deleteTitle: 'Hapus rekaman ini?',
  deleteBody:
    'Rekaman ini akan dihapus permanen. Teks yang sudah disisipkan ke notulensi tetap ada.',
  deleted: 'Rekaman dihapus.',
  deleteFailed: 'Gagal menghapus rekaman',
  block: (time: string, text: string) => `— Dari rekaman, ${time} —\n${text}`,
  /** Error code of a failed recording → what the reader can do about it. */
  errors: {
    AUDIO_TOO_LARGE:
      'Rekaman terlalu besar untuk layanan suara-ke-teks. Potong jadi beberapa bagian, lalu unggah lagi.',
    AI_DISABLED: 'Suara rapat belum diatur. Hubungi admin, atau ketik notulensinya.',
    AI_UNAVAILABLE: 'Layanan suara-ke-teks sedang tidak bisa dipakai. Coba lagi sebentar lagi.',
    AI_QUOTA_EXCEEDED: 'Kuota layanan suara-ke-teks habis. Hubungi admin, atau coba lagi nanti.',
    RATE_LIMITED: 'Terlalu sering memakai layanan ini. Tunggu sebentar, lalu coba lagi.',
    TRANSCRIBE_FAILED:
      'Rekaman gagal diubah jadi teks. Coba lagi; bila tetap gagal, ketik notulensinya.',
  } as Record<string, string>,
  unknownError: 'Rekaman gagal diubah jadi teks. Coba lagi sebentar lagi.',
} as const;
