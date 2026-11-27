/** Words of the full activity history of a project (H-B12). */
export const HISTORY_COPY = {
  title: 'Riwayat aktivitas',
  description: 'Semua perubahan pada proyek ini, yang terbaru di atas.',
  filterLabel: 'Saring aktivitas',
  kinds: { semua: 'Semua', proyek: 'Proyek & tahapan', anggota: 'Anggota' },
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
  /** Link at the foot of the "Aktivitas terakhir" card on Ringkasan. */
  seeAll: 'Lihat semua aktivitas',
} as const;
