/** Copy of "Ceritakan proyeknya" (story-mode): the story form and the draft review screen. */
import { PROJECT_DRAFT_TEXT_MAX } from '@server/ai/project-draft.limits';

export const STORY_COPY = {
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
  rateLimited: (seconds: number) => `Terlalu sering memakai ini. Coba lagi dalam ${seconds} detik.`,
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
} as const;
