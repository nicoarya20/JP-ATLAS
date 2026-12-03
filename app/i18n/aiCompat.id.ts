/** Copy of the "Mode kompatibel" switch of an AI slot on /dev/ai and the connection-test verdicts it explains. Source dictionary (Indonesian); `aiCompat.en.ts` mirrors it. */
export const aiCompatId = {
  label: 'Mode kompatibel (kirim instruksi di pesan pengguna)',
  description:
    'Untuk proxy yang membuang system prompt. Instruksi dikirim di dalam pesan pengguna pertama. Sedikit lebih lemah terhadap prompt injection, jadi nyalakan hanya bila uji koneksi menunjukkan system prompt diabaikan.',
  /** Test verdicts, shown instead of the server's text so they follow the interface language. */
  systemIgnored: 'Provider mengabaikan system prompt. Aktifkan mode kompatibel.',
  instructionsIgnored:
    'Provider tidak mengikuti instruksi walau mode kompatibel aktif. Coba model lain.',
} as const;
