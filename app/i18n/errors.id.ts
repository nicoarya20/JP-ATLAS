/** Indonesian copy for API failures: generic status text plus one line per PM error code. Source dictionary. */
import { PM_ERRORS, type PmCode } from '@server/pm/errors';

// The Indonesian PM text lives once, in the server catalog; this keeps the two from drifting.
const pm = Object.fromEntries(
  Object.entries(PM_ERRORS).map(([code, entry]) => [code, entry.message]),
) as Record<PmCode, string>;

export const errorsId = {
  unauthorized: 'Sesi Anda sudah berakhir. Masuk lagi untuk melanjutkan.',
  forbidden: 'Anda tidak punya izin untuk melakukan ini. Hubungi pengelola proyek bila perlu.',
  notFound: 'Data tidak ditemukan. Mungkin sudah dihapus; muat ulang halaman.',
  conflict: 'Data sudah berubah oleh orang lain. Muat ulang halaman, lalu coba lagi.',
  tooManyRequests: 'Terlalu banyak permintaan. Tunggu sebentar, lalu coba lagi.',
  network: 'Tidak bisa terhubung ke server. Periksa koneksi internet, lalu coba lagi.',
  generic: 'Terjadi kesalahan. Coba lagi.',
  server: 'Terjadi kesalahan di server. Coba lagi',
  serverWithRef: (ref: string) =>
    `Terjadi kesalahan di server. Coba lagi; sebutkan kode ${ref} bila melapor.`,
  serverPlain: 'Terjadi kesalahan di server. Coba lagi.',
  checkInput: (detail: string) => `Periksa isian: ${detail}`,
  statusStub: (status: number) => `Permintaan gagal (${status})`,
  rateLimitedWrites: (seconds: number) =>
    `Terlalu banyak perubahan. Coba lagi dalam ${seconds} detik.`,
  pm,
} as const;
