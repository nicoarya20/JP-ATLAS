/** Indonesian copy of the Inbox page and the bell. Card sentences and button labels come from the server catalog. */

export const INBOX_COPY = {
  title: 'Kotak masuk',
  description: 'Semua kabar dan permintaan untuk Anda',
  tabsLabel: 'Isi Kotak masuk',
  tabAction: (count: number) => `Perlu Anda tanggapi (${count})`,
  tabInfo: 'Kabar terbaru',
  loading: 'Memuat Kotak masuk',
  loadFailed: 'Kotak masuk belum bisa dimuat',
  retry: 'Muat ulang',
  loadMore: 'Muat lebih banyak',
  unread: 'Belum dibaca',
  unknownSentence: 'Ada kabar baru untuk Anda',
  emptyActionTitle: 'Semua beres',
  emptyActionBody: 'Tidak ada yang perlu Anda tanggapi saat ini.',
  emptyActionButton: 'Lihat Kabar terbaru',
  emptyInfoTitle: 'Belum ada kabar',
  emptyInfoBody: 'Kabar tentang tugas, acara, dan proyek Anda akan muncul di sini.',
  markAll: 'Tandai semua dibaca',
  markAllNone: 'Semua kabar sudah dibaca',
  markAllDone: 'Semua kabar sudah ditandai dibaca.',
  markAllFailed: 'Gagal menandai dibaca',
  now: 'Baru saja',
  yesterday: 'Kemarin',
} as const;

export const GROUP_HEADINGS = {
  today: 'Hari ini',
  yesterday: 'Kemarin',
  older: 'Lebih lama',
} as const;

/**
 * The bell and the menu badge. `n` is the number of open "Perlu Anda tanggapi" cards; `info` the unread
 * "Kabar terbaru" cards (QC-08), which only light a dot, so the accessible name tells the two apart.
 */
export const BELL_COPY = {
  label: (n: number, info = 0) => {
    const parts = [
      n > 0 ? `${n} hal perlu Anda tanggapi` : null,
      info > 0 ? `${info} kabar belum dibaca` : null,
    ].filter((part): part is string => part !== null);
    return parts.length > 0 ? `Kotak masuk, ${parts.join(' dan ')}` : 'Kotak masuk';
  },
  badgeTooltip: (n: number) => `${n} hal perlu Anda tanggapi.`,
  infoBadgeTooltip: (info: number) => `${info} kabar belum dibaca.`,
} as const;
/** Largest number written out on the bell; more reads "99+". */
export const BELL_MAX = 99;
