/** Indonesian copy of the typed minutes on the event detail (H-D3a) and its ways into the notes steps. */
export const NOTES_COPY = {
  title: 'Notulensi',
  badgeNone: 'Belum ada',
  badgeDraft: 'Draf',
  badgeWaiting: 'Menunggu dikonfirmasi',
  badgeConfirmed: 'Dikonfirmasi',
  empty: 'Belum ada notulensi.',
  emptyCanceled: 'Acara dibatalkan, jadi notulensi tidak bisa ditulis.',
  label: 'Isi notulensi',
  placeholder: 'Tulis hasil rapat: keputusan, tindak lanjut, dan siapa yang mengerjakan.',
  hint: 'Simpan sebagai draf selama rapat. Tandai final bila isinya sudah disepakati.',
  tooLong: (max: number) => `Notulensi maksimal ${max.toLocaleString('id-ID')} karakter.`,
  counter: (n: number, max: number) =>
    `${n.toLocaleString('id-ID')} / ${max.toLocaleString('id-ID')} karakter`,
  unsaved: 'Ada perubahan yang belum disimpan.',
  saveDraft: 'Simpan draf',
  savedDraft: 'Draf notulensi tersimpan.',
  confirm: 'Tandai final',
  confirmNeedsText: 'Tulis notulensi dulu sebelum menandainya final.',
  confirmTitle: 'Tandai notulensi final?',
  confirmBody:
    'Notulensi yang sudah final menjadi catatan resmi rapat dan tidak bisa diubah lagi oleh siapa pun.',
  confirmAction: 'Tandai final',
  confirmed: 'Notulensi ditandai final.',
  saveFailed: 'Gagal menyimpan notulensi',
  conflictTitle: 'Notulensi diubah orang lain',
  conflictBody:
    'Ada versi yang lebih baru. Tulisan Anda masih ada di kotak di bawah: muat versi terbaru, atau pertahankan tulisan Anda lalu simpan lagi.',
  conflictGone: 'Notulensi yang Anda buka sudah dihapus orang lain.',
  conflictFinal:
    'Notulensi ini sudah ditandai final oleh orang lain. Salin tulisan Anda bila masih diperlukan, lalu muat versi final.',
  latestLabel: 'Versi terbaru',
  takeLatest: 'Muat versi terbaru',
  takeFinal: 'Muat versi final',
  keepMine: 'Pertahankan tulisanku',
  photoEntry: 'Foto catatan ✦',
  toOutcomes: 'Lanjut ke hasil rapat ›',
  reviewResult: 'Periksa hasil',
  seeResult: 'Lihat hasil',
  hintProject:
    'Simpan sebagai draf selama rapat. Sesudah rapat, lanjut ke hasil rapat agar AI memilah tugasnya.',
} as const;
