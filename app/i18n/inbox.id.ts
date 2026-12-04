/** Indonesian copy of the Inbox page, the bell, the "Terlambat" card and the card sentences. Source dictionary. */
export const inboxId = {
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
  badCursor: 'Halaman Kotak masuk tidak dikenali. Muat ulang Kotak masuk dari awal.',
  now: 'Baru saja',
  yesterday: 'Kemarin',
  minutesAgo: (n: number) => `${n} menit lalu`,
  hoursAgo: (n: number) => `${n} jam lalu`,
  leaveDays: (n: number) => `${n} hari`,
  groups: {
    today: 'Hari ini',
    yesterday: 'Kemarin',
    older: 'Lebih lama',
  },
  bell: {
    label: (n: number, info = 0) => {
      const parts = [
        n > 0 ? `${n} hal perlu Anda tanggapi` : null,
        info > 0 ? `${info} kabar belum dibaca` : null,
      ].filter((part): part is string => part !== null);
      return parts.length > 0 ? `Kotak masuk, ${parts.join(' dan ')}` : 'Kotak masuk';
    },
    badgeTooltip: (n: number) => `${n} hal perlu Anda tanggapi.`,
    infoBadgeTooltip: (info: number) => `${info} kabar belum dibaca.`,
  },
  overdue: {
    actionsLabel: 'Tindakan untuk tugas terlambat',
    complete: 'Sudah selesai',
    completeDone: (n: number) => `#${n} ditandai selesai.`,
    completeFailed: 'Gagal menandai selesai',
    reschedule: 'Geser tenggat',
    rescheduleTitle: (n: number) => `Geser tenggat #${n}`,
    rescheduleBody:
      'Pilih tenggat baru dan tulis alasannya. Alasan dicatat sebagai komentar di tugas.',
    newDue: 'Tenggat baru',
    datePlaceholder: 'Pilih atau ketik tanggal',
    reason: 'Alasan',
    reasonPlaceholder: 'Mis. menunggu data dari klien',
    dueRequired: 'Pilih tenggat baru dulu.',
    dueInPast: 'Tenggat baru tidak boleh sebelum hari ini.',
    reasonRequired: 'Tulis alasannya agar tim paham.',
    rescheduleConfirm: 'Simpan tenggat baru',
    rescheduleDone: (date: string) => `Tenggat digeser ke ${date}.`,
    rescheduleFailed: 'Gagal menggeser tenggat',
    reasonFailedTitle: 'Alasan belum terkirim',
    reasonFailed:
      'Tenggat tersimpan, tetapi alasannya gagal dikirim. Tulis ulang di komentar tugas.',
    reasonComment: (date: string, reason: string) =>
      `Tenggat digeser ke ${date}. Alasan: ${reason}`,
    help: 'Minta bantuan',
    helpDone: (managers: number) =>
      managers > 0
        ? 'Permintaan bantuan terkirim ke pengelola proyek.'
        : 'Komentar terkirim. Belum ada pengelola lain yang bisa diberi tahu.',
    helpFailed: 'Gagal meminta bantuan',
    dueLine: (date: string, days: number) =>
      days > 0 ? `Tenggat ${date} · terlambat ${days} hari` : `Tenggat ${date}`,
  },
  /**
   * Card sentence and button per notification kind, in the project glossary ("yang mengerjakan", never
   * "assignee"); `{placeholders}` are filled by `cardSentence`. Rendered in the READER's language.
   */
  notif: {
    task_assigned: {
      sentence: '{actor} menunjuk Anda mengerjakan #{number}',
      system: 'Anda ditunjuk mengerjakan #{number}',
      button: 'Lihat tugas',
    },
    task_unassigned: {
      sentence: '{actor} mengganti yang mengerjakan #{number}',
      system: 'Anda tidak lagi mengerjakan #{number}',
      button: 'Lihat',
    },
    task_done: {
      sentence: '{actor} menandai #{number} selesai',
      system: '#{number} ditandai selesai',
      button: 'Lihat',
    },
    task_commented: {
      sentence: '{actor} menulis komentar di #{number}',
      bundled: '{count} komentar baru di #{number}',
      system: 'Ada komentar baru di #{number}',
      button: 'Lihat',
    },
    task_changed: {
      sentence: '{actor} mengubah #{number}',
      bundled: '{count} perubahan di #{number}',
      system: '#{number} berubah',
      button: 'Lihat',
    },
    project_member_added: {
      sentence: '{actor} menambahkan Anda ke proyek {project}',
      system: 'Anda ditambahkan ke proyek {project}',
      button: 'Lihat',
    },
    project_role_changed: {
      sentence: '{actor} mengubah peran Anda di proyek {project}',
      system: 'Peran Anda di proyek {project} berubah',
      button: 'Lihat',
    },
    user_pending: {
      sentence: '{name} baru mendaftar dan menunggu persetujuan',
      system: '{name} baru mendaftar dan menunggu persetujuan',
      button: 'Buka Pengguna',
    },
    task_review_requested: {
      sentence: '{actor} meminta Anda memeriksa #{number}',
      system: 'Anda diminta memeriksa #{number}',
      button: 'Periksa tugas',
    },
    task_review_fallback: {
      sentence: '#{number} menunggu diperiksa',
      system: '#{number} menunggu diperiksa',
      button: 'Periksa tugas',
    },
    task_returned: {
      sentence: '{actor} mengembalikan #{number} untuk diperbaiki',
      system: '#{number} dikembalikan untuk diperbaiki',
      button: 'Lihat tugas',
    },
    mention: {
      sentence: '{actor} menyebut nama Anda di #{number}',
      system: 'Nama Anda disebut di #{number}',
      button: 'Balas',
    },
    task_overdue: {
      sentence: '#{number} sudah lewat tenggat',
      system: '#{number} sudah lewat tenggat',
      button: 'Lihat tugas',
    },
    task_help_requested: {
      sentence: '{actor} minta bantuan untuk #{number}',
      system: 'Ada yang minta bantuan untuk #{number}',
      button: 'Lihat tugas',
    },
    event_reminder: {
      sentence: 'Pengingat acara {title}',
      system: 'Pengingat acara {title}',
      button: 'Lihat acara',
    },
    event_invited: {
      sentence: '{actor} mengundang Anda ke acara {title}',
      system: 'Anda diundang ke acara {title}',
      button: 'Lihat acara',
    },
    event_changed: {
      sentence: '{actor} mengubah acara {title}',
      bundled: '{count} perubahan pada acara {title}',
      system: 'Acara {title} berubah',
      button: 'Lihat acara',
    },
    event_canceled: {
      sentence: '{actor} membatalkan acara {title}',
      system: 'Acara {title} dibatalkan',
      button: 'Lihat acara',
    },
    event_transcript_ready: {
      sentence: 'Transkrip rapat {title} sudah siap',
      system: 'Transkrip rapat {title} sudah siap',
      button: 'Buka notulen',
    },
    leave_recorded: {
      sentence: 'Cuti Anda {outcome} oleh {actor}',
      system: 'Cuti Anda {outcome}',
      button: 'Lihat ketersediaan',
    },
  },
  /** The word `{outcome}` of a `leave_recorded` sentence, from the stored `change`. */
  leaveOutcomes: {
    set: 'dicatat',
    cleared: 'diakhiri',
  },
} as const;
