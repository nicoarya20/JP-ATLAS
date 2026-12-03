/** Copy of the meeting-result steps (AI task sorting), photo notes and meeting recordings. Source dictionary (Indonesian); `eventOutcomes.en.ts` must mirror it key for key. */
import { GROQ_MAX_AUDIO_MB, NOTE_AUDIO_MAX_MB } from '@server/event/note-recordings.storage';
export const eventOutcomesId = {
  outcomes: {
    pageTitle: 'Notulensi rapat',
    back: 'Kembali ke acara',
    stepOf: (n: number, total: number) => `Langkah ${n} dari ${total}`,
    steps: 2,

    // ⑤b Periksa teksnya
    textTitle: 'Periksa teksnya',
    textHint: 'Rapikan notulensi bila perlu. Teks inilah yang dipilah AI menjadi tugas.',
    otherWays: 'Cara lain',
    saveAndExit: 'Simpan dan keluar',
    next: 'Lanjut ›',
    nextCaption: 'Berikutnya: AI memilah tugas dari teks ini',
    extracting: 'AI sedang memilah tugas…',
    aiOff: 'Pemilah AI belum aktif. Notulensi ketik tetap bisa disimpan.',
    editEvent: 'Ubah acara',
    readOnly: 'Anda hanya bisa membaca notulensi ini.',
    saved: 'Notulensi tersimpan.',
    saveFailed: 'Gagal menyimpan notulensi',
    extractFailed: 'Gagal memilah notulensi',
    extractConflict:
      'Notulensi baru saja diubah orang lain. Periksa teksnya lalu tekan Lanjut lagi.',

    // Photo → text
    photoButton: 'Foto catatan ✦',
    photoNote: 'Foto dikirim ke layanan AI untuk dibaca.',
    photoReading: 'Membaca foto…',
    photoInserted: 'Teks dari foto disisipkan. Periksa lalu simpan.',
    photoFailed: 'Foto gagal dibaca',
    photoBlock: (time: string, text: string) => `— Dari foto, ${time} —\n${text}`,
    retry: 'Coba lagi',
    photosTitle: 'Foto catatan',
    photosEmpty: 'Belum ada foto catatan.',
    photosEmptyHint: 'Foto papan tulis atau catatan tangan lalu AI mengubahnya jadi teks.',
    photoAlt: (n: number) => `Foto catatan ${n}`,
    photoRawGone: 'Foto asli sudah dihapus otomatis.',
    photoAutoDelete: (date: string) => `Foto dihapus otomatis ${date}`,
    insertAgain: 'Sisipkan lagi',
    deletePhoto: 'Hapus foto',
    deletePhotoTitle: 'Hapus foto catatan ini?',
    deletePhotoBody: 'Foto ini akan dihapus permanen. Teks yang sudah disisipkan tetap ada.',
    photoDeleted: 'Foto catatan dihapus.',
    photoDeleteFailed: 'Gagal menghapus foto',
    photoStatus: { pending: 'Sedang dibaca', done: 'Terbaca', failed: 'Gagal dibaca' },
    noTranscript: 'Belum ada teks dari foto ini.',
    showAll: 'Tampilkan semua',
    hideAll: 'Sembunyikan',

    // ⑥ Tugas dari rapat
    tasksTitle: 'Tugas yang akan dibuat',
    tasksHint:
      'Periksa tiap tugas. Tidak ada tugas yang dibuat sebelum Anda menekan tombol di bawah.',
    noAssignee: 'Belum ada penerima',
    forWhom: (name: string) => `Untuk ${name}`,
    heard: (name: string) => `AI mendengar "${name}"`,
    fillFirst: 'Isi dulu',
    dueLabel: (date: string) => `Tenggat ${date}`,
    noDue: 'Tenggat belum diisi',
    pastDue: 'Tenggat ini sudah lewat',
    edit: 'Ubah',
    discard: 'Abaikan',
    discarded: (title: string) => `"${title}" diabaikan dari daftar.`,
    restore: 'Kembalikan',
    restored: 'Tugas dikembalikan ke daftar.',
    discardedTitle: (n: number) => `Diabaikan (${n})`,
    patchFailed: 'Gagal mengubah hasil rapat',
    empty: 'AI tidak menemukan tugas di notulensi ini.',
    emptyHint: 'Ringkasan rapat tetap bisa disimpan.',
    summary: 'Ringkasan rapat',
    summaryEmpty: 'Tidak ada keputusan, informasi, atau pertanyaan.',
    stale: 'Teks berubah sejak dipilah. Pilah ulang?',
    restale: 'Pilah ulang',
    createTasks: (n: number) => `Buat ${n} tugas`,
    saveSummary: 'Simpan ringkasan rapat',
    created: (n: number) =>
      n > 0 ? `${n} tugas dibuat dari hasil rapat.` : 'Ringkasan rapat tersimpan.',
    confirmFailed: 'Gagal membuat tugas',
    changed: 'Hasil rapat baru saja diubah orang lain. Periksa lagi.',
    waitingFor: (name: string) => `Menunggu dikonfirmasi oleh ${name}`,
    waitingNobody: 'Menunggu dikonfirmasi oleh pembuat acara atau pengelola proyek.',
    notExtracted: 'Notulensi ini belum dipilah AI.',
    backToText: '‹ Kembali ke teks',

    // Edit dialog
    editTitle: 'Ubah hasil rapat',
    fieldText: 'Judul tugas',
    fieldTextOther: 'Isi',
    fieldAssignee: 'Untuk siapa',
    fieldAssigneePlaceholder: 'Pilih orang',
    fieldDue: 'Tenggat',
    fieldDuePlaceholder: 'Pilih tanggal',
    fieldKind: 'Jenis',
    evidence: 'Dari notulensi',
    save: 'Simpan perubahan',
    savedItem: 'Hasil rapat diperbarui.',

    // ⑦ Hasil dikonfirmasi
    resultTitle: 'Hasil rapat',
    /** A personal event's minutes once marked final: no outcomes exist to confirm. */
    alreadyFinal: 'Notulensi sudah final.',
    alreadyConfirmed:
      'Hasil rapat ini sudah dikonfirmasi. Tugasnya bisa dibuka dari daftar di bawah.',
    confirmedBadge: (n: number) => `Dikonfirmasi · ${n} tugas`,
    createdTitle: 'Tugas yang dibuat',
    noCreated: 'Tidak ada tugas yang dibuat dari rapat ini.',
    createdHidden: 'Tugasnya ada di proyek yang tidak Anda ikuti.',
    taskCount: (n: number) => `(${n} tugas)`,
    taskRef: (n: number, title: string) => `#${n} ${title}`,
  },
  kind: {
    task: 'Tugas',
    decision: 'Keputusan',
    info: 'Informasi',
    question: 'Pertanyaan',
  },
  recordings: {
    button: 'Unggah rekaman ✦',
    modalTitle: 'Unggah rekaman rapat',
    consent: 'Peserta sudah diberi tahu rapat ini direkam',
    consentHint: 'Centang dulu sebelum memilih berkas.',
    pickFile: 'Pilih rekaman',
    formats: `mp3, m4a, wav, webm, ogg, atau flac · maksimal ${NOTE_AUDIO_MAX_MB} MB (±100 menit mp3)`,
    sentToAi: 'Rekaman dikirim ke layanan suara-ke-teks untuk diubah jadi teks.',
    tooLarge: (mb: string) =>
      `Rekaman ${mb} MB melebihi batas ${NOTE_AUDIO_MAX_MB} MB. Potong rekamannya atau kecilkan kualitasnya, atau pakai Rekam rapat.`,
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
    status: {
      pending: 'Sedang diubah',
      done: 'Sudah jadi teks',
      failed: 'Gagal',
      recording: 'Sedang direkam',
    },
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
      SPEAKERS_REQUIRED: `Rekaman di atas ${GROQ_MAX_AUDIO_MB} MB butuh slot AI Pemisah pembicara. Hubungi admin, atau pakai Rekam rapat.`,
      TRANSCRIBE_FAILED:
        'Rekaman gagal diubah jadi teks. Coba lagi; bila tetap gagal, ketik notulensinya.',
    } as Record<string, string>,
    unknownError: 'Rekaman gagal diubah jadi teks. Coba lagi sebentar lagi.',
  },
  /** Meeting AI refusals; `server/ai/meeting.limits.ts` builds its messages from this section. */
  ai: {
    disabled: 'Fitur AI belum aktif. Notulensi ketik tetap bisa disimpan.',
    unavailable: 'AI sedang tidak bisa dipakai. Coba lagi sebentar lagi, atau ketik notulensinya.',
    unreadable: 'Tulisan di foto tidak terbaca. Coba foto lebih dekat dan terang, atau ketik saja.',
    rateLimited: (seconds: number) =>
      `Terlalu sering memakai AI. Coba lagi dalam ${seconds} detik.`,
    textEmpty: 'Tulis atau tambahkan notulensi dulu, baru bisa dipilah.',
    textTooLong: (max: number) =>
      `Notulensi paling panjang ${max.toLocaleString('id-ID')} karakter untuk dipilah.`,
    /** Shown while a photo is read or the minutes are sorted. */
    waitHint: 'Ini bisa sampai 1 menit.',
  },
  /** Refusals of the outcome routes; `OUTCOME_MESSAGES` in `server/event/outcomes.dto.ts` reads this section. */
  messages: {
    confirmed: 'Hasil rapat ini sudah dikonfirmasi, jadi tidak bisa diubah lagi.',
    notWaiting: 'Pilah notulensinya dulu dengan AI, baru hasilnya bisa dikonfirmasi.',
    canceled: 'Acara ini sudah dibatalkan, jadi hasil rapatnya tidak bisa dipilah.',
    emptyText: 'Isi hasil rapat tidak boleh kosong.',
    textTooLong: (max: number) => `Isi hasil rapat maksimal ${max} karakter.`,
    badDate: 'Tenggat bukan tanggal yang sah.',
    badBase: 'Versi notulensi tidak dikenali. Muat versi terbaru, lalu coba lagi.',
    taskRefused: 'Ada hasil rapat yang tidak bisa dijadikan tugas. Periksa lalu coba lagi.',
  },
  /** Transport and image-preparation failures raised outside React (upload helpers). */
  transport: {
    network: 'Tidak bisa terhubung ke server. Periksa koneksi internet, lalu coba lagi.',
    timeout: 'Unggahan terlalu lama dan dihentikan. Coba lagi dengan koneksi yang lebih stabil.',
    abort: 'Unggahan dibatalkan. Pilih rekaman lagi untuk mengulang.',
    badResponse: 'Jawaban server tidak terbaca. Coba lagi sebentar lagi.',
    photoFallback: 'Foto gagal dibaca. Coba lagi sebentar lagi.',
    imageUnsupported: 'Format foto belum didukung. Simpan sebagai JPG lalu coba lagi.',
  },
} as const;
