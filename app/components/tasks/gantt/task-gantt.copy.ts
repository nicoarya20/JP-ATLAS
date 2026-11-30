/** Words of the task timeline (Gantt view of the task list); Indonesian, plain, never colour alone. */
export const TASK_GANTT_COPY = {
  regionLabel: 'Garis waktu tugas',
  rowsHeader: 'Tugas',
  today: 'Hari ini',
  todayIn: (date: string) => `Garis putus-putus merah: hari ini, ${date}.`,
  todayOut: (date: string) => `Hari ini (${date}) di luar rentang yang ditampilkan.`,
  scaleWeek: 'Satu kolom = satu pekan.',
  scaleMonth: 'Satu kolom = satu bulan.',
  scrollHint: 'Geser ke samping untuk melihat tanggal lainnya.',
  legendTitle: 'Arti warna batang',
  shapes:
    'Batang: mulai sampai tenggat. Belah ketupat: hanya ada tenggat. Batang pendek bergaris putus: hanya ada tanggal mulai.',
  overdueLegend: 'Bergaris tepi merah dengan ikon jam: terlambat.',
  overdue: 'Terlambat',
  nothingToDraw: 'Belum ada tugas yang punya tanggal untuk digambar.',
  nothingToDrawHint: 'Isi tanggal mulai atau tenggat tugas agar tampil di garis waktu.',
  unscheduledTitle: 'Tanpa tanggal',
  unscheduledHint: 'Tugas ini belum punya tanggal mulai maupun tenggat.',
  capped: (shown: number, total: number) =>
    `Menampilkan ${shown} dari ${total} tugas — persempit dengan saringan.`,
  range: (from: string, to: string) => `${from} – ${to}`,
  dueOnly: (date: string) => `Tenggat ${date}`,
  startOnly: (date: string) => `Mulai ${date}, belum ada tenggat`,
  barLabel: (title: string, from: string, to: string, status: string, late: boolean) =>
    `${title}: ${from} sampai ${to}. Status ${status}.${late ? ' Terlambat.' : ''}`,
  dueLabel: (title: string, date: string, status: string, late: boolean) =>
    `${title}: tenggat ${date}. Status ${status}.${late ? ' Terlambat.' : ''}`,
  startLabel: (title: string, date: string, status: string) =>
    `${title}: mulai ${date}, belum ada tenggat. Status ${status}.`,
} as const;
