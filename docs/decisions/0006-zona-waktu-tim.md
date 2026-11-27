# 0006 — Zona waktu tim menjadi setelan Admin

Dicatat 28 November 2026 (QC-09, gelombang SEDANG S6). Sumber keputusan: keputusan user 27 November 2026 atas temuan QC browser QC-09 (`tahapan-proyek/05-implementasi/HUTANG.md` §H-H). Kode yang menjalankannya: `server/metrics/team-zone.ts`, `server/metrics/config.ts`, `server/pm/metrics-env.ts`, `server/settings-team-zone.ts`, `server/api/settings-team-zone.ts`, `app/components/admin/settings/zona-waktu.card.tsx`, `app/root.tsx`, migrasi `0029_team_time_zone.sql`. Dokumen ini menjelaskan **kenapa**; apa yang dilakukan kode ada di kodenya.

## Konteks

`METRICS.TIME_ZONE` adalah konstanta `'Asia/Jakarta'` sejak S0.b (KEPUTUSAN-MVP-INTI Q1: "semua orang memakai WIB"). Asumsi itu ternyata salah untuk tim yang benar-benar memakai aplikasi: mereka di WITA. Akibatnya nyata dan terlihat di QC: jam 15:10 yang diketik di formulir acara tersimpan sebagai 16:10 WITA, "hari ini" berganti satu jam terlambat, dan jam pengingat serta briefing ikut WIB. Variabel `APP_TIME_ZONE` memang ada, tetapi hanya dibaca `getMetrics()`; sekitar separuh pemanggil membaca `METRICS.TIME_ZONE` langsung, jadi env itu pun tidak mengubah semuanya.

## Keputusan

1. **Satu zona untuk seluruh tim, dipilih Admin** di Pengaturan › Identitas: WIB `Asia/Jakarta` (bawaan), WITA `Asia/Makassar`, atau WIT `Asia/Jayapura`. Admin dan Super-admin boleh menulis, seperti identitas aplikasi (AD-03); menyamar ditolak. Tetap satu zona untuk semua orang (Q1 dipertahankan), bukan zona per pengguna.
2. **Tidak ada pemanggil yang diubah.** `METRICS.TIME_ZONE` menjadi getter yang membaca nilai terkini dari satu slot di `globalThis` (bundle SSR membawa salinan kedua modul, jadi variabel modul biasa tidak cukup). Server mengisi slot saat boot dan setiap kali setelan disimpan; browser mengisinya dari loader root sebelum anak-anaknya merender, sehingga SSR dan hidrasi mencetak tanggal yang sama. `getMetrics().TIME_ZONE` juga dibuat hidup, kalau tidak ia menyalin zona saat pertama dipanggil dan setelan baru tak terbaca sampai restart.
3. **Urutan sumber:** pilihan Admin → `APP_TIME_ZONE` (bila nama zona sah) → `Asia/Jakarta`. Kolom `app_setting.team_time_zone` NULL berarti belum dipilih, jadi migrasi saja tidak mengubah tanggal apa pun. Nilai tersimpan di luar ketiga zona (build lama, sunting tangan) dibaca sebagai "belum dipilih"; nilai slot yang tidak dikenal `Intl` jatuh ke bawaan, tidak pernah memecahkan semua tanggal.

## Kenapa ini perubahan kontrak, dan kenapa tetap `contract-v1`

`server/metrics/*` beku menurut 0002 §2. Nama ekspor tidak berubah (`METRICS` tetap `METRICS`, bentuknya sama), jadi snapshot `tests/contract-v1.test.ts` hanya bertambah satu baris untuk modul baru `team-zone.ts` ("menambah"). Yang berubah adalah **perilaku**: `TIME_ZONE` tidak lagi tetap. Itu yang dicatat di sini sebagai keputusan tertulis pemilik.

## Dampak

- **Tanggal "hari ini"** (terlambat, mandek, tenggat, Beranda, Tim, Sampah) berganti pada tengah malam zona terpilih. Pada WITA, pukul 00.00–00.59 WITA kini sudah tanggal baru; sebelumnya masih tanggal kemarin.
- **Jam di formulir acara** dibaca dalam zona tim, jadi 15:10 yang diketik tersimpan 15:10 WITA.
- **Pengingat acara dan briefing**: saat pengingat dikirim tetap dihitung dari instan acara (UTC); yang mengikuti zona baru, tanpa restart, adalah jam yang ditulis di kartunya serta batas "hari ini/besok" Agenda dan briefing Beranda.
- **Data lama tidak dimigrasi.** Semua instan disimpan UTC; hanya cara membacanya yang bergeser. Tanggal kalender murni (`YYYY-MM-DD`, mis. tenggat) tidak berubah nilainya, tetapi "terlambat"-nya dihitung terhadap hari ini zona baru.
- **Sesaat setelah boot** (sebelum slot terisi) server memakai `APP_TIME_ZONE`/WIB. Jendelanya satu kueri setelan.

## Yang sengaja tidak dikerjakan

Zona per pengguna, zona di luar tiga zona Indonesia, dan pemindahan acara yang sudah dibuat ke jam dinding baru. Ketiganya mengubah makna data atau melampaui keputusan user.
