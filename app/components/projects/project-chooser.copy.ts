/** Copy of the "how do you want to start?" screen that comes before the project form (flow ②). */
export const CHOOSER_COPY = {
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
} as const;
