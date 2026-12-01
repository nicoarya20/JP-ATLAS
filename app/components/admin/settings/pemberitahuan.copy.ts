/** Copy of Pengaturan › Pemberitahuan (M09): the team's notification defaults. */
export const TEAM_NOTIFICATIONS_COPY = {
  switchesTitle: 'Bawaan pemberitahuan tim',
  switchesDescription:
    'Berlaku untuk orang yang belum memilih sendiri di Pengaturan akun. Pilihan pribadi selalu menang, jadi mengubah bawaan di sini tidak menimpa pilihan siapa pun.',
  news: 'Kabar terbaru di Kotak masuk',
  newsHint:
    'Perubahan tugas, komentar, dan acara di proyek. Tugas yang perlu ditanggapi selalu tampil.',
  eventReminder: 'Pengingat acara',
  eventReminderHint: 'Kartu pengingat di Kotak masuk sebelum acara dimulai.',
  on: 'Aktif',
  off: 'Nonaktif',
  remindersTitle: 'Pengingat untuk acara baru',
  remindersDescription:
    'Sudah dicentang saat seseorang membuat acara baru; pembuatnya masih bisa mengubahnya. Acara yang sudah ada tidak berubah.',
  remindersLabel: 'Kirim pengingat',
  remindersMax: (max: number) => `Paling banyak ${max} pengingat per acara.`,
  remindersNone: 'Tanpa centang: acara baru dibuat tanpa pengingat.',
  save: 'Simpan pemberitahuan',
  saved: 'Bawaan pemberitahuan tim disimpan.',
  saveFailed: 'Gagal menyimpan pemberitahuan tim',
  loading: 'Memuat bawaan pemberitahuan…',
  loadFailed: 'Gagal memuat bawaan pemberitahuan',
  loadFailedHint: 'Pengaturan tidak bisa dibaca dari server. Coba lagi.',
  retry: 'Coba lagi',
} as const;
