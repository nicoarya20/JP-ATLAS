/** Copy of the meeting minutes export (PDF via the browser's print dialog). Source dictionary (Indonesian); `eventMinutes.en.ts` mirrors it. */
export const eventMinutesId = {
  meta: { title: 'Cetak notulensi' },
  /** "Ekspor PDF" on the event detail and the notes page, and its options modal. */
  exportButton: 'Ekspor PDF',
  /** Why the notes page's button is disabled: the step still missing. */
  exportBlocked: {
    confirmOutcomes: 'Konfirmasi hasil rapat dulu',
    waitingConfirm: 'Menunggu dikonfirmasi oleh pembuat acara atau Pengelola proyek',
    markFinal: 'Tandai notulensi final dulu',
  },
  modalTitle: 'Ekspor notulensi ke PDF',
  modalIntro:
    'Pratinjau terbuka di tab baru. Pilih "Cetak / Simpan PDF", lalu pilih "Simpan sebagai PDF" di dialog cetak.',
  includeTranscript: 'Sertakan transkrip rekaman',
  includeTranscriptHint: 'Dengan label pembicara bila tersedia.',
  includePhotos: 'Sertakan foto rapat',
  openPreview: 'Buka pratinjau',
  /** Refusal of the print page before the outcomes are confirmed (409). */
  notConfirmed:
    'Notulensi baru bisa diekspor setelah hasil rapat dikonfirmasi. Konfirmasi hasil rapat dulu, lalu coba lagi.',
  /** Refusal of the print page of an event without a project before the minutes are final (409). */
  notFinal:
    'Notulensi baru bisa diekspor setelah ditandai final. Tandai notulensi final dulu, lalu coba lagi.',
  /** On-screen toolbar of the print page (hidden on paper). */
  toolbar: { print: 'Cetak / Simpan PDF', back: 'Kembali' },
  doc: {
    kicker: 'Notulensi rapat',
    project: 'Proyek',
    date: 'Tanggal',
    time: 'Waktu',
    place: 'Tempat',
    organiser: 'Penyelenggara',
    attendees: 'Peserta',
    summary: 'Ringkasan dan catatan',
    summaryEmpty: 'Tidak ada catatan tertulis.',
    decisions: 'Keputusan',
    information: 'Informasi',
    questions: 'Pertanyaan terbuka',
    empty: 'Tidak ada.',
    tasks: 'Tindak lanjut',
    tasksEmpty: 'Tidak ada tugas dari rapat ini.',
    tasksHidden: (n: number) =>
      `${n} tugas dibuat dari rapat ini. Rinciannya hanya terlihat oleh anggota proyek.`,
    colTask: 'Tugas',
    colAssignee: 'Penanggung jawab',
    colDue: 'Tenggat',
    colStatus: 'Status sekarang',
    appendixTranscript: 'Lampiran: transkrip rekaman',
    transcriptEmpty: 'Belum ada rekaman yang selesai disalin.',
    recordingHeading: (n: number, when: string) => `Rekaman ${n} · ${when}`,
    appendixPhotos: 'Lampiran: foto rapat',
    photosEmpty: 'Tidak ada foto rapat yang tersimpan.',
    photoAlt: (n: number) => `Foto rapat ${n}`,
    footer: (name: string, date: string) =>
      `Disusun dengan bantuan AI, ditinjau oleh ${name} pada ${date}`,
    unknownReviewer: 'peninjau tidak diketahui',
    /** The footer of a personal event's minutes when nobody is recorded as marking them final. */
    footerUnreviewed: 'Disusun dengan bantuan AI',
    /** CSS page counter around the number: "Halaman 2 dari 5". */
    pageOf: { page: 'Halaman ', of: ' dari ' },
  },
};
