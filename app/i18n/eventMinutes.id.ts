/** Copy of the meeting minutes export (PDF via the browser's print dialog). Source dictionary (Indonesian); `eventMinutes.en.ts` mirrors it. */
export const eventMinutesId = {
  meta: { title: 'Cetak notulensi' },
  /** "Ekspor PDF" on the notes page and its options modal. */
  exportButton: 'Ekspor PDF',
  exportDisabled: 'Ekspor PDF tersedia setelah hasil rapat dikonfirmasi.',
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
    /** CSS page counter around the number: "Halaman 2 dari 5". */
    pageOf: { page: 'Halaman ', of: ' dari ' },
  },
};
