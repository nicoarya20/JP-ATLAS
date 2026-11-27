/** Words of the full activity history of a project (H-B12). */
export const HISTORY_COPY = {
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
} as const;
