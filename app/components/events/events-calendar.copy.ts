/** Indonesian copy of the Events calendar (H-D3c / E-14). */
export const CALENDAR_COPY = {
  viewLabel: 'Pilih tampilan acara',
  list: 'Daftar',
  calendar: 'Kalender',
  scaleLabel: 'Skala kalender',
  month: 'Bulan',
  week: 'Minggu',
  prevMonth: 'Bulan sebelumnya',
  nextMonth: 'Bulan berikutnya',
  prevWeek: 'Minggu sebelumnya',
  nextWeek: 'Minggu berikutnya',
  today: 'Hari ini',
  more: (n: number) => `${n} lagi`,
  dayLabel: (name: string, n: number) => (n === 0 ? name : `${name}, ${n} acara`),
  noEvents: 'Tidak ada acara di hari ini.',
  loading: 'Memuat kalender acara',
  truncated:
    'Terlalu banyak acara di rentang ini, jadi sebagian tidak tampil. Saring per jenis atau proyek.',
} as const;
