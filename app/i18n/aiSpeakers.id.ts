/** Copy of the "Pemisah pembicara" slot on /dev/ai and its recording test. Source dictionary (Indonesian); `aiSpeakers.en.ts` mirrors it. */
export const aiSpeakersId = {
  featureLabel: 'Pemisah pembicara',
  /** Info box at the top of the slot form. */
  about:
    'Pemisah pembicara menyalin rekaman sambil menandai siapa yang bicara (Pembicara 1, 2, 3). Slot ini hanya memakai AssemblyAI dan tidak punya cadangan dari .env: bila kosong, fitur ini mati.',
  adapterHint: 'Tetap AssemblyAI untuk Pemisah pembicara.',
  /** Slot life-cycle copy that differs from other slots: there is no Default or env to fall back to. */
  slot: {
    disabledHint: 'Bila dinonaktifkan, Pemisah pembicara mati sampai slot diaktifkan lagi.',
    removeBody:
      'Pemisah pembicara akan mati sampai slot AssemblyAI disimpan lagi. Key yang tersimpan ikut terhapus permanen.',
    removed: 'Slot dihapus. Pemisah pembicara mati sampai slot disimpan lagi.',
  },
  timeoutHint: 'Batas waktu tiap permintaan ke AssemblyAI; maksimal 300 detik.',
  sample: {
    title: 'Uji rekaman',
    description:
      'Unggah satu rekaman (mis. podcast) untuk melihat hasil pemisahan pembicara. Rekaman dikirim ke AssemblyAI dan tidak disimpan di aplikasi ini.',
    needsSlot: 'Simpan slot dengan key yang aktif dulu, lalu uji rekaman di sini.',
    fileLabel: 'Berkas rekaman',
    filePlaceholder: 'Pilih berkas audio',
    fileHint: (mb: number) => `MP3, M4A, WAV, WebM, OGG, atau FLAC, maksimal ${mb} MB.`,
    run: 'Pisahkan pembicara',
    running: 'Rekaman panjang bisa butuh beberapa menit. Jangan tutup panel ini.',
    summary: (speakers: number, duration: string) => `${speakers} pembicara · durasi ${duration}`,
    speaker: (n: number) => `Pembicara ${n}`,
    empty: 'Tidak ada ucapan yang terdeteksi di rekaman ini.',
    resultLabel: 'Hasil pemisahan pembicara',
    successToast: (speakers: number) => `Selesai: ${speakers} pembicara terdeteksi.`,
  },
  errors: {
    title: 'Uji rekaman gagal',
    fileRequired: 'Pilih berkas rekaman dulu.',
    tooLarge: (mb: number) => `Rekaman terlalu besar. Pilih berkas di bawah ${mb} MB.`,
    badType: 'Jenis berkas tidak didukung. Pakai MP3, M4A, WAV, WebM, OGG, atau FLAC.',
    notConfigured: 'Pemisah pembicara belum diatur. Simpan slot AssemblyAI dengan key dulu.',
    rateLimited: 'Terlalu sering menguji. Tunggu satu menit, lalu coba lagi.',
    sampleTimeout:
      'Rekaman terlalu lama diproses untuk uji. Coba berkas berdurasi 15 menit atau kurang.',
    providerSaid: (text: string) => `Pesan AssemblyAI: ${text}`,
  },
  /** Why the provider failed, by failure kind; each says what to do next. */
  failure: {
    timeout: 'AssemblyAI belum selesai dalam batas waktu. Coba rekaman yang lebih pendek.',
    network: 'AssemblyAI tidak bisa dihubungi. Periksa alamat dasar dan jaringan server.',
    rate_limited: 'AssemblyAI membatasi permintaan. Tunggu sebentar, lalu coba lagi.',
    auth: 'Key ditolak AssemblyAI. Periksa key di slot ini.',
    not_found: 'Alamat AssemblyAI tidak ditemukan. Periksa alamat dasar.',
    unsupported: 'Model tidak mendukung permintaan ini. Periksa nama model.',
    http_client: 'AssemblyAI menolak permintaan. Periksa model dan berkasnya.',
    http_server: 'AssemblyAI sedang bermasalah. Coba lagi nanti.',
    bad_response: 'AssemblyAI tidak bisa memproses rekaman ini. Coba berkas lain.',
    truncated: 'Jawaban AssemblyAI terpotong. Coba lagi.',
    too_large: 'Berkas terlalu besar untuk AssemblyAI. Pilih berkas lebih kecil.',
    breaker_open: 'Penyedia sedang dijeda sementara. Coba lagi sebentar lagi.',
    unexpected: 'Terjadi kesalahan tak terduga. Coba lagi.',
  },
};
