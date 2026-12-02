/** Indonesian copy for the project Anggota tab and its modals. Source dictionary. */
const LEAD = 'Pengelola utama';

export const projectMembersId = {
  /** Indonesian copy for the project "Anggota" tab (⑪, P3 §2); role labels stay in `projects.copy`. */

  members: {
    title: 'Anggota proyek',
    description: 'Siapa saja yang ikut dalam proyek ini dan apa perannya.',
    tableLabel: 'Daftar anggota proyek',
    colName: 'Nama',
    colRole: 'Peran',
    colActions: 'Aksi',
    leadBadge: LEAD,
    you: '(Anda)',
    viewerHint: 'Hanya melihat dan berkomentar',
    add: 'Tambah anggota',
    changeRole: 'Ubah peran',
    remove: 'Keluarkan',
    changeRoleOf: (name: string) => `Ubah peran ${name}`,
    removeOf: (name: string) => `Keluarkan ${name}`,
    emptyTitle: 'Belum ada anggota.',
    emptyBody: 'Tambahkan orang yang ikut mengerjakan proyek ini.',
    loadFailed: 'Daftar anggota gagal dimuat. Muat ulang halaman, lalu coba lagi.',
  },

  /** Written reasons beside a disabled action (UX §5); the server answers the same cases with 409/422. */
  block: {
    lastManager: 'Proyek harus punya minimal satu pengelola. Tunjuk pengelola lain dulu.',
    isLead: `Orang ini masih ${LEAD}. Ganti ${LEAD} di halaman Ubah proyek dulu.`,
    self: 'Anda tidak bisa mengeluarkan diri sendiri. Minta pengelola lain melakukannya.',
  },

  /** The release line of the T2 dialogs (TD-01); a count of 0 says nothing, so only these two texts exist. */
  release: {
    unknown: 'Tugas terbukanya di proyek ini akan dilepas dari pengerjanya.',
    some: (openTasks: number) => `${openTasks} tugas terbuka akan dilepas dari pengerjanya.`,
  },

  roleModal: {
    title: (name: string) => `Ubah peran ${name}`,
    label: 'Peran baru',
    /** Under the viewer option when the member works on tasks now (TD-01). */
    viewerReleases: 'Tugas terbukanya di proyek ini akan dilepas.',
    submit: 'Lanjutkan',
    cancel: 'Batal',
  },

  addModal: {
    title: 'Tambah anggota',
    person: 'Orang',
    personPlaceholder: 'Ketik nama',
    personRequired: 'Pilih orang yang akan ditambahkan.',
    nothingFound: 'Tidak ada orang dengan nama itu.',
    searchFailed: 'Daftar orang gagal dimuat. Coba lagi sebentar lagi.',
    role: 'Peran',
    submit: 'Tambahkan ke proyek',
    cancel: 'Batal',
  },
} as const;
