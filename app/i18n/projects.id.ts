/** Indonesian copy for the project list, header, form and project-level toasts. Source dictionary. */
/** "Lead" in the wireframe; KB-8 approved this wording on 16 Oct 2026. Change this line only if renamed. */
const LEAD = 'Pengelola utama';
const NOT_FOUND = 'Proyek tidak ditemukan atau Anda tidak punya akses.';

export const projectsId = {
  /** "Lead" in the wireframe; KB-8 approved this wording on 16 Oct 2026. Change this line only if renamed. */
  lead: LEAD,

  /** Role inside one project (glossary); not in pm-labels, which covers status/priority/condition only. */
  memberRole: {
    manager: 'Pengelola',
    member: 'Anggota',
    viewer: 'Pemantau',
  },

  tabsLabel: 'Bagian proyek',
  tabs: {
    summary: 'Ringkasan',
    tasks: 'Tugas',
    phases: 'Tahapan',
    members: 'Anggota',
    activity: 'Aktivitas',
  },

  header: {
    back: 'Kembali ke daftar proyek',
    menuLabel: 'Menu proyek',
    edit: 'Ubah proyek',
    due: 'Tenggat',
    noDue: 'Belum ada tenggat',
    noLead: 'Belum ditunjuk',
    status: 'Status',
    condition: 'Kondisi',
  },

  /** Q12: closed projects still accept tasks; D10: PM/watchers who only read. */
  banner: {
    closed: (statusLabel: string) =>
      `Proyek ini sudah ${statusLabel.toLowerCase()}. Tugas baru tetap boleh ditambahkan.`,
    readOnly: 'Anda hanya bisa melihat proyek ini.',
  },

  summary: {
    progressTitle: 'Progres',
    tasksLabel: 'Tugas selesai',
    timeLabel: 'Waktu berjalan',
    timeUnknown: '—',
    timeUnknownHint: 'Isi tanggal mulai dan tenggat agar waktu berjalan bisa dihitung.',
    timeOverrun: 'Tenggat sudah lewat',
    timeUsed: (percent: number) => `${percent}%`,
    datesStart: (date: string) => `Mulai ${date}`,
    datesDue: (date: string) => `tenggat ${date}`,
    datesLeft: (days: number) => `sisa ${days} hari`,
    datesDueToday: 'tenggat hari ini',
    datesLate: (days: number) => `terlambat ${days} hari`,
    overdueNone: 'Tidak ada tugas yang terlambat.',
    overdueSome: (n: number) => `${n} tugas melewati tenggat.`,
    highlightsTitle: 'Tugas yang perlu perhatian',
    highlightsEmpty: 'Belum ada tugas yang perlu disorot.',
    highlightsEmptyHint:
      'Tugas yang terlambat, jatuh tempo hari ini, atau berprioritas tinggi akan muncul di sini.',
  },

  notFound: 'Proyek tidak ditemukan atau Anda tidak punya akses.',

  /** Toast texts for `useProjectActions`. */
  action: {
    created: (name: string) => `Proyek "${name}" dibuat.`,
    updated: 'Perubahan proyek disimpan.',
    statusChanged: (statusLabel: string) => `Status proyek diubah menjadi ${statusLabel}.`,
    memberAdded: (name: string) => `${name} ditambahkan ke proyek.`,
    roleChanged: (name: string) => `Peran ${name} diubah.`,
    memberRemoved: (name: string) => `${name} dikeluarkan dari proyek.`,
    createFailed: 'Gagal membuat proyek',
    updateFailed: 'Gagal menyimpan proyek',
    statusFailed: 'Gagal mengubah status proyek',
    addMemberFailed: 'Gagal menambahkan anggota',
    changeRoleFailed: 'Gagal mengubah peran',
    removeMemberFailed: 'Gagal mengeluarkan anggota',
  },

  /** T2 dialogs (CLAUDE.md UX §1) for the member actions that need one. */
  confirm: {
    removeTitle: (name: string) => `Keluarkan ${name}?`,
    removeBody: 'Ia tidak bisa lagi melihat proyek ini.',
    removeLabel: 'Keluarkan dari proyek',
    roleTitle: (name: string) => `Ubah peran ${name}?`,
    roleBody: (roleLabel: string) =>
      `Peran barunya: ${roleLabel}. Hak aksesnya di proyek ikut berubah.`,
    roleLabel: 'Ubah peran',
  },

  /**
   * Project-specific wording for API error codes; wins over the server text so the UI says
   * "Pengelola utama" consistently. Codes not listed fall back to the server's own message.
   */
  errors: {
    NOT_FOUND: NOT_FOUND,
    NOT_MANAGER: 'Hanya pengelola proyek ini yang boleh mengubahnya.',
    NOT_APP_ROLE: 'Hanya Admin dan Project Manager yang bisa membuat proyek.',
    LEAD_MUST_BE_MANAGER: `${LEAD} harus berperan Pengelola di proyek ini.`,
    LAST_MANAGER: 'Proyek harus punya minimal satu pengelola. Tunjuk pengelola lain dulu.',
    IS_LEAD: `Orang ini masih ${LEAD}. Jadikan orang lain ${LEAD} dulu.`,
    PROJECT_IN_TRASH: 'Proyek ini ada di Sampah. Pulihkan proyeknya dulu.',
    IMPERSONATING: 'Saat menyamar sebagai pengguna lain, aksi ini dinonaktifkan.',
    ROLE_CANNOT_TRASH: 'Hanya Admin atau Project Manager yang boleh menghapus proyek.',
  },

  /** Project list page (①②, P3 §2). */
  list: {
    title: 'Proyek',
    description: 'Proyek yang Anda ikuti dan perkembangannya.',
    create: 'Proyek baru',
    tableLabel: 'Daftar proyek',
    gridLabel: 'Kartu proyek',
    ganttLabel: 'Jadwal proyek',
    searchLabel: 'Cari proyek',
    // The server matches the name only, so the placeholder must not promise a description search.
    searchPlaceholder: 'Cari nama proyek…',
    scopeLabel: 'Tampilkan',
    scopeMine: 'Proyek saya',
    scopeAll: 'Semua proyek',
    statusLabel: 'Saring menurut status',
    statusAll: 'Semua',
    sortLabel: 'Urutkan',
    sortPrefix: 'Urutkan:',
    sortDue: 'Tenggat terdekat',
    sortRecent: 'Terakhir diubah',
    sortName: 'Nama',
    colName: 'Nama proyek',
    colStatus: 'Status',
    colCondition: 'Kondisi',
    colProgress: 'Progres',
    colDue: 'Tenggat',
    colLead: LEAD,
    noCondition: 'Kondisi hanya dihitung untuk proyek yang berjalan.',
    open: 'Buka proyek',
    more: 'Tampilkan lebih banyak',
    shown: (shown: number, total: number) => `Menampilkan ${shown} dari ${total} proyek`,
    loadFailed: 'Gagal memuat proyek',
  },

  /** Switch between the table, the cards and the timeline of the project list. */
  view: {
    label: 'Pilih tampilan daftar proyek',
    list: { label: 'List', hint: 'Tampilan daftar' },
    grid: { label: 'Grid', hint: 'Tampilan kartu' },
    gantt: { label: 'Gantt', hint: 'Tampilan jadwal (Gantt)' },
  },

  /** Gantt view of the project list: the bars, the "today" line and the projects without dates. */
  gantt: {
    rowsHeader: 'Proyek',
    today: 'Hari ini',
    todayIn: (date: string) => `Garis putus-putus merah: hari ini, ${date}.`,
    todayOut: (date: string) => `Hari ini (${date}) di luar rentang yang ditampilkan.`,
    scrollHint: 'Geser ke samping untuk melihat bulan lainnya.',
    /** H-I4: the default timeline shows the work still ahead. */
    settledHidden:
      'Proyek Selesai dan Dibatalkan tidak ditampilkan di Gantt. Pilih status Selesai untuk melihatnya.',
    legendTitle: 'Arti warna batang',
    legendNoCondition: 'Proyek tanpa kondisi memakai warna statusnya.',
    dueOnlyLegend: 'Belah ketupat: baru ada tenggat, belum ada tanggal mulai.',
    nothingToDraw: 'Belum ada proyek yang punya tanggal untuk digambar.',
    nothingToDrawHint: 'Isi tanggal mulai dan tenggat proyek agar tampil di jadwal.',
    unscheduledTitle: 'Belum ada tanggal',
    unscheduledHint: 'Proyek ini belum punya tenggat, jadi belum bisa digambar di jadwal.',
    onlyStart: (date: string) => `Baru ada tanggal mulai: ${date}.`,
    range: (from: string, to: string) => `${from} – ${to}`,
    dueOnly: (date: string) => `Tenggat ${date}`,
    barLabel: (name: string, from: string, to: string, status: string, progress: string) =>
      `${name}: ${from} sampai ${to}. Status ${status}. ${progress}`,
    dueLabel: (name: string, date: string, status: string) =>
      `${name}: tenggat ${date}. Status ${status}.`,
    progress: (percent: number) => `${percent}% selesai`,
    noTasks: 'Belum ada tugas',
  },

  /** Empty states: no project yet (can create), Member not in any project, filters matching nothing. */
  empty: {
    mineTitle: 'Anda belum ikut proyek mana pun.',
    mineBody: 'Proyek tempat Anda menjadi anggota tampil di sini. Proyek lain ada di Semua proyek.',
    mineAction: 'Lihat Semua proyek',
    creatorTitle: 'Belum ada proyek.',
    creatorBody: 'Buat proyek pertama Anda.',
    creatorAction: 'Buat proyek',
    memberTitle: 'Anda belum masuk proyek apa pun.',
    memberBody: 'Minta admin atau project manager menambahkan Anda.',
    filteredTitle: 'Tidak ada proyek yang cocok.',
    filteredBody: 'Ubah kata pencarian atau status, atau hapus saringannya.',
    filteredAction: 'Hapus saringan',
  },

  /** New project form (④). Labels sit above the fields; required ones carry Mantine's asterisk. */
  form: {
    title: 'Proyek baru',
    description: 'Isi data proyek. Hanya nama yang wajib; sisanya bisa diubah nanti.',
    back: 'Kembali ke daftar proyek',
    forbidden: 'Hanya Admin dan Project Manager yang bisa membuat proyek.',
    name: 'Nama proyek',
    namePlaceholder: 'Contoh: Renovasi Dapur',
    nameRequired: 'Nama proyek wajib diisi.',
    nameTooLong: (max: number) => `Nama proyek paling banyak ${max} huruf.`,
    descriptionLabel: 'Deskripsi',
    descriptionHint: 'Tujuan proyek dan hal penting yang perlu diketahui tim.',
    descriptionTooLong: (max: number) => `Deskripsi paling banyak ${max} huruf.`,
    status: 'Status awal',
    priority: 'Prioritas',
    lead: LEAD,
    leadHint: `${LEAD} otomatis berperan Pengelola.`,
    startDate: 'Tanggal mulai',
    dueDate: 'Tenggat',
    datePlaceholder: 'Pilih atau ketik tanggal',
    dueBeforeStart: 'Tenggat tidak boleh sebelum tanggal mulai.',
    quickLabel: 'Isi tenggat cepat dari tanggal mulai',
    quick: { w1: '1 minggu', w2: '2 minggu', m1: '1 bulan', m3: '3 bulan' },
    submit: 'Buat proyek',
    cancel: 'Batal',
  },

  /** "Tambah anggota" inside the form; only name and job title of people are shown (Q8). */
  picker: {
    label: 'Anggota',
    hint: 'Pembuat proyek otomatis menjadi Pengelola. Tambahkan orang lain bila perlu.',
    search: 'Cari orang',
    searchPlaceholder: 'Ketik nama',
    nothingFound: 'Tidak ada orang dengan nama itu.',
    failed: 'Daftar orang gagal dimuat. Coba lagi sebentar lagi.',
    roleOf: (name: string) => `Peran ${name}`,
    remove: (name: string) => `Hapus ${name} dari daftar`,
    you: '(Anda)',
  },

  statTiles: {
    label: 'Ringkasan proyek',
    total: 'Semua proyek',
    attention: 'Perlu perhatian',
    unknown: '—',
    unknownHint: 'Angka belum bisa dimuat.',
  },

  tile: { tasksDone: 'Tugas selesai', progress: 'Progres' },

  /** Browser-tab titles of the project routes (the brand suffix is added by each route). */
  meta: {
    list: 'Proyek',
    create: 'Proyek Baru',
    members: 'Anggota Proyek',
    edit: 'Ubah Proyek',
    fallback: 'Proyek',
    tasksOf: (name: string) => `Tugas ${name}`,
    phasesOf: (name: string) => `Tahapan ${name}`,
    activityOf: (name: string) => `Aktivitas ${name}`,
  },
} as const;
