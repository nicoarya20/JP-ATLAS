/** Indonesian copy for creating a project from a story or a template. Source dictionary. */
import { PROJECT_DRAFT_TEXT_MAX } from '@server/ai/project-draft.limits';

export const projectCreateId = {
  /** Copy of "Ceritakan proyeknya" (story-mode): the story form and the draft review screen. */

  story: {
    textLabel: 'Ceritakan proyeknya',
    textPlaceholder:
      'Contoh: Mau renovasi dapur. Minggu pertama beli material, minggu kedua bongkar dan pasang, deadline sebulan dari sekarang, prioritas tinggi.',
    textHint: (len: number) => `${len}/${PROJECT_DRAFT_TEXT_MAX} karakter`,
    submit: 'Susun draf',
    composing: 'Menyusun draf…',
    back: 'Kembali ke pilihan cara',
    /** Review screen: back to the story form with the text kept (it drops the draft, not the story). */
    editStory: 'Ubah cerita',
    fallbackNotice:
      'Ceritakan proyeknya belum bisa dipakai sekarang. Cerita Anda sudah dipindahkan ke kolom deskripsi — lanjutkan di form.',
    rateLimited: (seconds: number) =>
      `Terlalu sering memakai ini. Coba lagi dalam ${seconds} detik.`,
    genericError: 'Gagal menyusun draf. Coba lagi.',
    reviewTitle: 'Periksa draf proyek',
    reviewDescription:
      'AI menyusun tahapan dan tugas yang Anda sebut di cerita, tanpa menambah tugas sendiri. Ubah, lengkapi, atau hapus sebelum disimpan.',
    questionTitle: 'Ceritanya belum jelas',
    questionHint: 'Tambahkan keterangan di cerita Anda, lalu susun draf lagi.',
    questionFallback: 'Isi form saja',
    phasesTitle: 'Tahapan',
    looseTasksTitle: 'Tugas tanpa tahapan',
    noPhases: 'Tidak ada tahapan yang diusulkan.',
    noLooseTasks: 'Tidak ada tugas lepas yang diusulkan.',
    removePhase: 'Hapus fase ini',
    removeTask: 'Hapus tugas ini',
    phaseStart: 'Mulai',
    phaseEnd: 'Selesai',
    phaseDatePlaceholder: 'Pilih tanggal',
    phaseDescription: 'Deskripsi tahapan',
    phaseDescriptionPlaceholder: 'Belum ada deskripsi',
    phaseEndBeforeStart: 'Tanggal selesai tidak boleh sebelum tanggal mulai.',
    phaseOutOfOrder: 'Mulainya sebelum tahapan di atasnya. Urutkan tanggalnya.',
    phaseBeforeProject: (date: string) => `Tidak boleh sebelum proyek mulai (${date}).`,
    phaseAfterDue: (date: string) => `Tidak boleh melewati tenggat proyek (${date}).`,
    phaseDatesInvalid: 'Periksa tanggal tahapan yang ditandai merah, lalu buat proyek lagi.',
    membersTitle: 'Usulan anggota',
    membersHint:
      'Orang yang disebut di cerita. Centang yang ingin ditambahkan; yang tidak dicentang tidak ditambahkan.',
    noSuggestions: 'Tidak ada orang di cerita yang cocok dengan akun.',
    mentionedAs: (name: string) => `Disebut "${name}"`,
    addSuggestion: (name: string) => `Tambahkan ${name} sebagai anggota`,
    roleOf: (name: string) => `Peran ${name}`,
    unmatched: (name: string) =>
      `"${name}" tidak ditemukan. Tambahkan lewat isian Anggota bila perlu.`,
    submitCreate: 'Buat proyek',
    submitFailed: 'Gagal membuat proyek',
    templateSaved: (name: string) => `Template "${name}" disimpan.`,
    templateSaveFailed: 'Gagal menyimpan template',
  },

  /** Copy of "Pakai template" (template-mode): picker, instantiate form and "Simpan sebagai template" on a project. */
  template: {
    pickerTitle: 'Pilih template',
    pickerEmpty: 'Belum ada template.',
    pickerEmptyHint:
      'Template dibuat dari proyek yang sudah ada. Buka proyek, lalu pilih "Simpan sebagai template".',
    openProjects: 'Lihat daftar proyek',
    useButton: 'Pakai template',
    deleteButton: 'Hapus template',
    sourceProject: 'Dari proyek',
    sourceStory: 'Dari cerita AI',
    sourceManual: 'Manual',
    phaseCount: (n: number) => `${n} fase`,
    taskCount: (n: number) => `${n} tugas`,
    createdAt: (date: string) => `Dibuat ${date}`,
    deleteConfirmTitle: (name: string) => `Hapus template "${name}"?`,
    deleteConfirmBody: 'Template ini akan dihapus permanen.',
    deleteConfirmLabel: 'Hapus template',
    deleted: (name: string) => `Template "${name}" dihapus.`,
    deleteFailed: 'Gagal menghapus template',
    loadFailed: 'Gagal memuat daftar template',

    saveFromProject: 'Simpan sebagai template',
    saveDialogTitle: 'Simpan sebagai template',
    saveDialogHint:
      'Yang disimpan hanya kerangkanya: tahapan, tugas, dan jarak harinya. Orang, status, dan progres tidak ikut.',
    saveDialogSubmit: 'Simpan template',
    cancel: 'Batal',
    saved: (name: string) => `Template "${name}" disimpan.`,
    savedOmitted: (name: string, phases: number, tasks: number) =>
      `Template "${name}" disimpan, tetapi ${[
        phases > 0 ? `${phases} tahapan` : '',
        tasks > 0 ? `${tasks} tugas` : '',
      ]
        .filter(Boolean)
        .join(' dan ')} tidak ikut karena batas ukuran template.`,
    saveFailed: 'Gagal menyimpan template. Coba lagi.',
    nameLabel: 'Nama template',
    descriptionLabel: 'Deskripsi',

    useFormTitle: (name: string) => `Pakai template "${name}"`,
    startDateLabel: 'Tanggal mulai',
    startDateHint: 'Semua hari ke-N di template dihitung dari tanggal ini.',
    priorityLabel: 'Prioritas',
    dueDateLabel: 'Tenggat',
    dueDateHint: 'Opsional. Kosongkan bila proyek belum punya tenggat.',
    dueDateSuggested: (days: number) =>
      `Diisi dari tahapan template (hari ke-${days}). Ubah atau kosongkan bila perlu.`,
    dueBeforeStart: 'Tenggat tidak boleh sebelum tanggal mulai.',
    nameOverrideLabel: 'Nama proyek (opsional, isi untuk mengganti)',
    useSubmit: 'Pakai template',
    useFailed: 'Gagal membuat proyek dari template',
    // Not named `useSucceeded`: a "use…" name called as a function reads as a React hook to lint rules.
    applySucceeded: (name: string) => `Proyek "${name}" dibuat dari template.`,
  },
} as const;
