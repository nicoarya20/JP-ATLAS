/** Indonesian copy of the Beranda: the widgets and the sentences the server composes (briefing, Ask Data, activity). Source dictionary. */

/** ", tenggat tinggal 16 hari" or ", tenggatnya sudah lewat 2 hari"; nothing for a project without a due date. */
function dueClause(dueIn: number | null): string {
  if (dueIn === null) return '';
  return dueIn < 0 ? `, tenggatnya sudah lewat ${-dueIn} hari` : `, tenggat tinggal ${dueIn} hari`;
}

export const homeId = {
  title: 'Beranda',
  error: 'Bagian ini belum bisa dimuat.',
  staleTitle: 'Data terbaru belum bisa dimuat. Yang tampil mungkin sudah lama.',
  retry: 'Coba lagi',
  more: 'Lihat semua',
  welcome: {
    title: 'Ringkasan kerja hari ini',
    body: 'Fokus, agenda, dan kabar proyek Anda dirangkum di bawah. Mulai dari yang paling mendesak.',
    greeting: {
      pagi: 'Selamat pagi',
      siang: 'Selamat siang',
      sore: 'Selamat sore',
      malam: 'Selamat malam',
    },
    fallbackName: 'pengguna',
  },
  briefing: {
    title: 'Ringkasan Harian',
    subtitle: 'Apa yang perlu saya tahu hari ini?',
    footnote: (time: string) => `Disusun otomatis dari data proyek · diperbarui ${time}`,
  },
  counters: {
    unassigned: {
      label: 'Belum ada yang mengerjakan',
      hint: 'belum diberikan ke siapa pun di proyek yang Anda kelola',
    },
    inProgress: {
      label: 'Sedang dikerjakan',
      hint: 'sedang dikerjakan di proyek yang Anda kelola',
    },
    completed: { label: 'Selesai', hint: 'selesai di proyek yang Anda kelola' },
    unit: 'tugas',
    notManager:
      'Kartu ini menghitung tugas di proyek yang Anda kelola. Anda belum mengelola proyek apa pun.',
    noProject:
      'Kartu ini menghitung tugas di proyek yang Anda kelola. Anda belum masuk proyek apa pun.',
  },
  focus: {
    title: 'Fokus Saya',
    subtitle: 'Apa yang harus saya kerjakan sekarang?',
    done: 'Selesai',
    start: 'Mulai kerjakan',
    review: 'Periksa',
    late: (days: number) => `Terlambat ${days} hari`,
    all: (n: number) => `Lihat semua tugas (${n})`,
    awaiting: (n: number) => `${n} menunggu diperiksa`,
    waitingReview: 'Menunggu pemeriksaan Anda',
    empty: 'Tidak ada tugas yang menunggu Anda. Semua beres.',
    emptyAction: 'Lihat tugas',
    noProjectTitle: 'Anda belum masuk proyek apa pun',
    noProjectHint: 'Minta Admin atau Project Manager menambahkan Anda ke sebuah proyek.',
    completed: (title: string) => `"${title}" ditandai selesai.`,
    started: (title: string) => `"${title}" mulai dikerjakan.`,
    failed: 'Gagal mengubah status tugas',
    groups: {
      overdue: 'Terlambat',
      today: 'Hari ini',
      tomorrow: 'Besok',
      week: 'Minggu ini',
      later: 'Nanti',
      none: 'Tanpa tenggat',
    },
  },
  done: {
    title: 'Selesai Pekan Ini',
    empty: 'Belum ada tugas selesai pekan ini.',
    more: (total: number) => `Lihat semua (${total})`,
  },
  ask: {
    title: 'Tanya Data',
    subtitle: 'Pilih pertanyaan tentang proyek Anda',
    note: 'Jawaban disusun dari data proyek Anda. Tanya bebas belum tersedia.',
    list: 'Pertanyaan',
  },
  agenda: {
    title: 'Agenda & Proyek',
    subtitle: 'Ada acara apa? Proyek saya bagaimana?',
    today: 'Hari ini',
    tomorrow: 'Besok',
    empty: 'Tidak ada acara hari ini atau besok.',
    emptyAction: 'Lihat acara',
    projects: 'Proyek saya',
    noProjects: 'Belum ada proyek berjalan.',
    noProjectsHint: 'Proyek yang Anda ikuti dan sedang berjalan muncul di sini.',
    due: (day: string) => `tenggat ${day}`,
  },
  activity: {
    title: 'Aktivitas Terbaru',
    empty: 'Belum ada aktivitas di proyek Anda.',
  },
  /** Sentences composed on the server in the reader's language. */
  server: {
    briefing: {
      nothing: 'Tidak ada yang mendesak hari ini.',
      overdueOne: (title: string, days: number) =>
        `Ada 1 tugas yang terlambat: "${title}" sudah lewat ${days} hari.`,
      overdueMany: (n: number, title: string, days: number) =>
        `Ada ${n} tugas yang terlambat, paling lama "${title}" (lewat ${days} hari).`,
      review: (n: number) => `${n} tugas menunggu pemeriksaan Anda.`,
      today: (tasks: number, events: number) => {
        const parts = [tasks > 0 ? `${tasks} tugas` : null, events > 0 ? `${events} acara` : null];
        return `Hari ini ada ${parts.filter(Boolean).join(' dan ')}.`;
      },
      attention: (name: string, late: boolean, reason: string | null) =>
        `Proyek "${name}" ${late ? 'terlambat' : 'perlu perhatian'}${reason ? `: ${reason}` : ''}.`,
      readyToClose: ({ name, others }: { name: string; others: number }) =>
        others > 0
          ? `Semua tugas proyek "${name}" dan ${others} proyek lain sudah selesai — tandai proyeknya Selesai.`
          : `Semua tugas proyek "${name}" sudah selesai — tandai proyek Selesai.`,
    },
    askQuestions: {
      behind: 'Proyek mana yang tertinggal?',
      stalled: 'Tugas apa yang paling lama tertunda?',
      busiest: 'Siapa paling banyak tugas?',
    },
    ask: {
      noProjects: 'Belum ada proyek berjalan untuk dibandingkan.',
      behind: (name: string, done: number, total: number, dueIn: number | null) =>
        `${name} paling tertinggal: baru ${done} dari ${total} tugas selesai${dueClause(dueIn)}.`,
      behindNoTasks: (name: string) => `${name} belum punya tugas, jadi belum bisa dinilai.`,
      noStalled: 'Tidak ada tugas yang terlambat. Semua sesuai jadwal.',
      stalled: (title: string, project: string, days: number) =>
        `"${title}" (${project}) sudah lewat ${days} hari dan belum selesai.`,
      noBusiest: 'Belum ada tugas aktif yang punya penanggung jawab.',
      busiest: (name: string, n: number) => `${name} paling banyak tugas: ${n} tugas aktif.`,
      tasks: (n: number) => `${n} tugas`,
      noTasks: 'Belum ada tugas',
    },
    done: {
      me: 'Anda',
      nobody: 'Belum ada pengerja',
      today: 'hari ini',
      yesterday: 'kemarin',
    },
    names: {
      me: 'Anda',
      someone: 'Seseorang',
      former: 'Mantan anggota',
    },
    /** One sentence per `task_activity.action`; `comment` is a comment row, which is not an activity action. */
    sentences: {
      comment: (who: string, title: string) => `${who} menambah catatan di "${title}"`,
      created: (who: string, title: string) => `${who} membuat tugas "${title}"`,
      started: (who: string, title: string) => `${who} mulai mengerjakan "${title}"`,
      unstarted: (who: string, title: string) => `${who} membatalkan mulai "${title}"`,
      completed: (who: string, title: string) => `${who} menyelesaikan "${title}"`,
      reopened: (who: string, title: string) => `${who} membuka lagi "${title}"`,
      canceled: (who: string, title: string) => `${who} membatalkan tugas "${title}"`,
      uncanceled: (who: string, title: string) => `${who} memulihkan tugas "${title}"`,
      assignee_changed: (who: string, title: string) =>
        `${who} mengganti penanggung jawab "${title}"`,
      due_date_changed: (who: string, title: string) => `${who} mengubah tenggat "${title}"`,
      priority_changed: (who: string, title: string) => `${who} mengubah prioritas "${title}"`,
      // Only ever read once the task is live again (the feed filters trashed tasks out), so the pair
      // reads as the round trip it was rather than as news of a task that is gone.
      trashed: (who: string, title: string) => `${who} menghapus tugas "${title}" ke Sampah`,
      restored: (who: string, title: string) => `${who} memulihkan tugas "${title}" dari Sampah`,
    },
    /** For an action the dictionary does not know: history written by a newer version must still read. */
    activityFallback: (who: string, title: string) => `${who} mengubah "${title}"`,
  },
} as const;
