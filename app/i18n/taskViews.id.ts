/** Indonesian words of the task views: the Tabel/Kanban/Gantt switch, the Kanban board and the Gantt timeline. */

export const taskViewsId = {
  /** "Tabel / Kanban / Gantt" switch of the task list; every option shows an icon and a word. */
  view: {
    label: 'Pilih tampilan tugas',
    tabel: 'Tabel',
    kanban: 'Kanban',
    gantt: 'Gantt',
  },
  kanban: {
    boardLabel: 'Papan Kanban tugas',
    columnEmpty: 'Belum ada tugas',
    columnLoadFailed: (status: string) => `Kolom ${status} gagal dimuat.`,
    columnCount: (n: number) => `${n} tugas`,
    columnPager: (status: string) => `Halaman kolom ${status}`,
    dueIgnored: 'Saringan tenggat tidak berlaku di kolom ini.',
    steps: (done: number, total: number) => `${done}/${total}`,
    stepsLabel: (done: number, total: number) => `${done} dari ${total} langkah selesai`,
    kindLabel: (name: string) => `Jenis: ${name}`,
  },
  /** Words of the task timeline (Gantt view of the task list); plain, never colour alone. */
  gantt: {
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
  },
} as const;
