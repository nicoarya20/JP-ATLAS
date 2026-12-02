/** Copy of the Team area: list and person detail. Source dictionary (Indonesian); `team.en.ts` must mirror it key for key. */
import { projectsId } from './projects.id';
export const teamId = {
  list: {
    title: 'Tim',
    description: 'Siapa saja di tim Anda dan sedang mengerjakan apa',
    projectLabel: 'Pilih proyek',
    allProjects: 'Semua proyek',
    unknownProject: 'Proyek terpilih',
    searchLabel: 'Cari nama orang',
    searchPlaceholder: 'Cari nama…',
    sortPrefix: 'Urutkan:',
    sortName: 'Nama',
    sortActive: 'Tugas aktif terbanyak',
    listLabel: 'Daftar orang di tim',
    you: '(Anda)',
    view: 'Lihat',
    viewLabel: (name: string) => `Lihat ${name}`,
    noProjects: 'Belum ada proyek bersama',
    moreProjects: (n: number) => `dan ${n} proyek lain`,
    people: (n: number) => `${n} orang`,
    active: (n: number) => `${n} tugas aktif`,
    overdue: (n: number) => `${n} terlambat`,
    noOverdue: 'tidak ada yang terlambat',
    elsewhere: '· juga di proyek lain',
    /** H-I7: open tasks the person created that nobody works on yet; never part of "tugas aktif". */
    createdUnassigned: (n: number) => `${n} dibuat, belum ada pengerja`,
    // QC-10: a task nobody works on yet belongs to no one's load, so the numbers say what they count.
    activeNote:
      'Tugas aktif = tugas yang ditunjuk ke orang itu. Tugas buatannya yang belum ada pengerjanya dihitung terpisah.',
    partial: (n: number) => `dari ${n} orang yang tampil`,
    shown: (shown: number, total: number) => `Menampilkan ${shown} dari ${total} orang`,
    more: 'Tampilkan lebih banyak',
    loading: 'Memuat daftar tim',
    loadFailed: 'Gagal memuat daftar tim',
    retry: 'Coba lagi',
    emptyTitle: 'Belum ada orang di tim ini',
    emptyBody: 'Orang akan muncul di sini setelah Anda bergabung di sebuah proyek.',
    filteredTitle: 'Tidak ada orang yang cocok',
    filteredBody: 'Coba ubah nama yang dicari atau pilih proyek lain.',
    clear: 'Hapus saringan',
  },
  detail: {
    back: 'Kembali ke Tim',
    fallbackTitle: 'Tim',
    noProjects: 'Belum ada proyek bersama.',
    reloadFailed: 'Gagal memuat ulang data orang ini. Coba lagi.',
    reload: 'Muat ulang',
  },
  profile: {
    title: 'Profil',
    jobTitle: 'Jabatan',
    department: 'Divisi',
    email: 'Email',
    phone: 'Nomor ponsel',
    accountRole: 'Peran akun',
    empty: 'Belum diisi',
  },
  projects: { title: 'Proyek bersama' },
  tasks: {
    title: 'Tugas aktif',
    hidden: 'Jumlah tugas hanya terlihat oleh orang itu sendiri, Pengelola proyek, dan Admin.',
    empty: 'Tidak ada tugas aktif.',
    noDue: 'Belum ada tenggat',
    due: 'Tenggat',
    otherProject: 'Proyek lain',
    taskList: 'Daftar tugas aktif',
  },
  /** Role inside one project: one source, the projects dictionary, so both screens spell it alike. */
  roles: projectsId.memberRole,
  notFound: 'Orang ini tidak ditemukan atau Anda tidak punya akses.',
  loadSummary: (active: number, overdue: number) => `${active} tugas aktif · ${overdue} terlambat`,
  tasksCapped: (shown: number, active: number) =>
    `Menampilkan ${shown} tugas yang paling terlambat dari ${active} tugas aktif.`,
  alsoElsewhere: (name: string) =>
    `${name} juga mengerjakan proyek lain. Rinciannya hanya terlihat oleh Pengelola proyek itu dan Admin.`,
  sharedProjects: (n: number) => `${n} proyek bersama`,
  /** Replaces the message of a known error code on the list; anything else keeps the generic wording. */
  errors: {
    NOT_FOUND: 'Proyek ini tidak ditemukan atau Anda tidak punya akses. Pilih "Semua proyek".',
    SORT_NOT_ALLOWED: 'Urutan ini hanya untuk Pengelola dan Admin. Pilih urutan Nama.',
  },
  /** Leave line on cards and profiles; the date is a short date ("16 Okt"). */
  availability: {
    until: (date: string) => `Cuti sampai ${date}`,
  },
  meta: { title: 'Tim' },
} as const;
