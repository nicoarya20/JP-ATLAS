/** Indonesian copy for the project screens (lane L1b); enum labels stay in `~/lib/pm-labels`. */
import type { ProjectMemberRole } from '@server/pm/enums';
import type { PmCode } from '@server/pm/errors';

/** "Lead" in the wireframe; KB-8 approved this wording on 16 Oct 2026. Change this line only if renamed. */
export const LABEL_LEAD = 'Pengelola utama';

/** Role inside one project (glossary); not in pm-labels, which covers status/priority/condition only. */
export const MEMBER_ROLE_LABELS: Record<ProjectMemberRole, string> = {
  manager: 'Pengelola',
  member: 'Anggota',
  viewer: 'Pemantau',
};

export const PROJECT_TABS_LABEL = 'Bagian proyek';
export const PROJECT_TABS = {
  summary: 'Ringkasan',
  tasks: 'Tugas',
  phases: 'Tahapan',
  members: 'Anggota',
  activity: 'Aktivitas',
} as const;

export const HEADER_COPY = {
  back: 'Kembali ke daftar proyek',
  menuLabel: 'Menu proyek',
  edit: 'Ubah proyek',
  due: 'Tenggat',
  noDue: 'Belum ada tenggat',
  noLead: 'Belum ditunjuk',
  status: 'Status',
  condition: 'Kondisi',
} as const;

/** Q12: closed projects still accept tasks; D10: PM/watchers who only read. */
export const BANNER_COPY = {
  closed: (statusLabel: string) =>
    `Proyek ini sudah ${statusLabel.toLowerCase()}. Tugas baru tetap boleh ditambahkan.`,
  readOnly: 'Anda hanya bisa melihat proyek ini.',
} as const;

export const SUMMARY_COPY = {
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
} as const;

export const NOT_FOUND_TEXT = 'Proyek tidak ditemukan atau Anda tidak punya akses.';

/** Toast texts for `useProjectActions`. */
export const ACTION_COPY = {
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
} as const;

/** T2 dialogs (CLAUDE.md UX §1) for the member actions that need one. */
export const CONFIRM_COPY = {
  removeTitle: (name: string) => `Keluarkan ${name}?`,
  removeBody: 'Ia tidak bisa lagi melihat proyek ini.',
  removeLabel: 'Keluarkan dari proyek',
  roleTitle: (name: string) => `Ubah peran ${name}?`,
  roleBody: (roleLabel: string) =>
    `Peran barunya: ${roleLabel}. Hak aksesnya di proyek ikut berubah.`,
  roleLabel: 'Ubah peran',
} as const;

/**
 * Project-specific wording for API error codes; wins over the server text so the UI says
 * "Pengelola utama" consistently. Codes not listed fall back to the server's own message.
 */
export const PROJECT_ERROR_MESSAGES: Partial<Record<PmCode, string>> = {
  NOT_FOUND: NOT_FOUND_TEXT,
  NOT_MANAGER: 'Hanya pengelola proyek ini yang boleh mengubahnya.',
  NOT_APP_ROLE: 'Hanya Admin dan Project Manager yang bisa membuat proyek.',
  LEAD_MUST_BE_MANAGER: `${LABEL_LEAD} harus berperan Pengelola di proyek ini.`,
  LAST_MANAGER: 'Proyek harus punya minimal satu pengelola. Tunjuk pengelola lain dulu.',
  IS_LEAD: `Orang ini masih ${LABEL_LEAD}. Jadikan orang lain ${LABEL_LEAD} dulu.`,
  PROJECT_IN_TRASH: 'Proyek ini ada di Sampah. Pulihkan proyeknya dulu.',
  IMPERSONATING: 'Saat menyamar sebagai pengguna lain, aksi ini dinonaktifkan.',
  ROLE_CANNOT_TRASH: 'Hanya Admin atau Project Manager yang boleh menghapus proyek.',
};

/** Project list page (①②, P3 §2). */
export const LIST_COPY = {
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
  colLead: LABEL_LEAD,
  noCondition: 'Kondisi hanya dihitung untuk proyek yang berjalan.',
  open: 'Buka proyek',
  more: 'Tampilkan lebih banyak',
  shown: (shown: number, total: number) => `Menampilkan ${shown} dari ${total} proyek`,
  loadFailed: 'Gagal memuat proyek',
} as const;

/** Switch between the table, the cards and the timeline of the project list. */
export const VIEW_COPY = {
  label: 'Pilih tampilan daftar proyek',
  list: { label: 'List', hint: 'Tampilan daftar' },
  grid: { label: 'Grid', hint: 'Tampilan kartu' },
  gantt: { label: 'Gantt', hint: 'Tampilan jadwal (Gantt)' },
} as const;

/** Gantt view of the project list: the bars, the "today" line and the projects without dates. */
export const GANTT_COPY = {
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
} as const;

/** Empty states: no project yet (can create), Member not in any project, filters matching nothing. */
export const EMPTY_COPY = {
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
} as const;

/** New project form (④). Labels sit above the fields; required ones carry Mantine's asterisk. */
export const FORM_COPY = {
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
  lead: LABEL_LEAD,
  leadHint: `${LABEL_LEAD} otomatis berperan Pengelola.`,
  startDate: 'Tanggal mulai',
  dueDate: 'Tenggat',
  datePlaceholder: 'Pilih atau ketik tanggal',
  dueBeforeStart: 'Tenggat tidak boleh sebelum tanggal mulai.',
  quickLabel: 'Isi tenggat cepat dari tanggal mulai',
  submit: 'Buat proyek',
  cancel: 'Batal',
} as const;

/** "Tambah anggota" inside the form; only name and job title of people are shown (Q8). */
export const PICKER_COPY = {
  label: 'Anggota',
  hint: 'Pembuat proyek otomatis menjadi Pengelola. Tambahkan orang lain bila perlu.',
  search: 'Cari orang',
  searchPlaceholder: 'Ketik nama',
  nothingFound: 'Tidak ada orang dengan nama itu.',
  failed: 'Daftar orang gagal dimuat. Coba lagi sebentar lagi.',
  roleOf: (name: string) => `Peran ${name}`,
  remove: (name: string) => `Hapus ${name} dari daftar`,
  you: '(Anda)',
} as const;
