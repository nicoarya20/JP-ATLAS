# Audit detail tugas & tab Tugas proyek terhadap wireframe (sisa H-C1)

> 27 Nov 2026 · worker S8 (gelombang SEDANG) · audit kode statis pada `feature/desktop-ui-revamp@f6edcb93`, ditambah SSR satu tugas contoh di server lokal sendiri (h1 + urutan heading). Tidak ada kode Tugas yang diubah (milik worker S4).
> Wireframe: Penpot board `03 · Tugas` ⑧⑨⑩⑪ dan `02 · Proyek` ⑨, diringkas di `flow/01-inventaris-penpot.md` (SCR-TUGAS-08..11, SCR-PROYEK-09). Daftar & form sudah diaudit 19 Okt (laporan `tm-L1`, `tm-F1`) dan tidak diulang di sini.
> Ukuran: **S** ≤ 1 hari AI, **M** ≈ 1,5–2, **L** ≥ 3. Kolom "Kapan": **sekarang** = bisa dikerjakan di S2/S3 tanpa fitur baru; **S4/S5** = menunggu alur Periksa, Bukti, Ketergantungan, atau Tag (sengaja belum dibangun, lihat komentar `TaskHeader.tsx:1-5`).

## Ringkasan
- **Detail tugas** (`app/routes/app/task-detail.tsx`): kerangka cocok — Kembali, judul `h1`, tombol langkah dari server, menu ⋯ (Ubah, Batalkan, Hapus ke Sampah dengan Urungkan), Langkah-langkah + "Tambah langkah", "Obrolan & riwayat" dengan kolom komentar. **13 selisih**: 6 bisa sekarang (5 S, 1 M), 7 menunggu S4/S5.
- **Tab Tugas proyek** (`app/routes/app/project/tasks.tsx`): daftar bersama yang dikunci ke proyek. **7 selisih**: 4 bisa sekarang (S), 3 menunggu S4/S5 atau Papan.
- Selisih terbesar yang bisa dikerjakan sekarang: **panel fakta samping** (D-01, M) dan **kolom Jenis** di tabel (P-03, S).

## A. Detail tugas (SCR-TUGAS-08 / -09 / -10 / -11)

| # | Wireframe | Kode sekarang | Lokasi | Usulan | Ukuran | Kapan | Status |
|---|---|---|---|---|---|---|---|
| D-01 | Panel fakta di **sisi kanan**: Yang mengerjakan, Tenggat, Prioritas, Jenis, Perlu diperiksa, Tag, Dibuat oleh | Fakta satu baris di bawah judul (`Proyek`, `Jenis`, `Mengerjakan`, `Tenggat`), status + prioritas sebagai lencana | `app/components/tasks/TaskHeader.tsx:73-110` | `Grid` dua kolom dari `md` (isi 8 / panel 4, panel `Paper` dengan `Fact` bertumpuk); di bawah `md` tetap satu kolom seperti sekarang. Pindahkan `Fact` ke `TaskFactsPanel.tsx` agar `TaskHeader` tetap ≤150 baris | M | sekarang | Selesai `ddeda06e` |
| D-02 | "Dibuat oleh" | Tidak tampil, padahal `TaskDetail.creator` sudah dikirim | `server/task/task.dto.ts:101` (`creator`), `TaskHeader.tsx` | Tambah `Fact` "Dibuat oleh" (nama, atau "Pengguna dihapus" bila null) | S | sekarang | Selesai `ddeda06e` |
| D-03 | Form ⑥ punya Tahapan dan Tanggal mulai; detail perlu menampilkannya agar tidak "hilang" setelah disimpan | `phase` dan `startDate` ada di DTO, tidak tampil | `task.dto.ts:63` (`phase`), `:99` (`startDate`), `TaskHeader.tsx` | `Fact` "Tahapan" (tautan ke tab Tahapan proyek) dan "Mulai" (`DateText`), hanya bila terisi | S | sekarang | Selesai `ddeda06e` |
| D-04 | Urutan judul halaman | `h1` judul → `h3` Deskripsi / Langkah-langkah / Obrolan & riwayat (SSR: `1333`), loncat `h2` | `task-detail.tsx:70`, `TaskChecklist.tsx:161`, `TaskTimeline.tsx:22` | `Title order={2} size="h3"` (tampilan tetap) — sisa LK-02 | S | sekarang | Selesai `ddeda06e` |
| D-05 | Kolom komentar "@nama untuk menyebut" | Placeholder "Tulis komentar untuk tim…"; mention belum ada (katalog notifikasi mencadangkannya untuk S4) | `app/components/tasks/task-body.copy.ts:50`, `server/notification/notification.catalog.ts:53` | Biarkan sampai mention dibangun; **jangan** menulis "@nama" di placeholder sebelum fiturnya ada | – | S4 | Belum (S4) |
| D-06 | Menu ⋯ berisi "Batalkan tugas" dan "Hapus ke Sampah" | "Ubah tugas", "Batalkan tugas", "Hapus tugas" + petunjuk "Dipindah ke Sampah. Bisa dipulihkan…" | `TaskMenu.tsx:52-73`, `tasks.copy.ts:84-87` | Ganti label `DELETE_COPY.menuItem` → "Hapus ke Sampah" (sesuai wireframe dan T1: kata kerjanya menyebut tujuan) | S | sekarang | Selesai `b3558a87` |
| D-07 | Modal Batalkan: "Dobel / sudah ada, Tidak jadi dikerjakan, Di luar cakupan proyek, Salah buat, Lainnya"; catatan wajib bila Lainnya | "Tugas dobel, Tidak diperlukan lagi, Bukan bagian proyek ini, Salah dibuat, Lainnya"; `noteRequired` | `tasks.copy.ts:182, 193-199` | Tidak perlu diubah: arti sama, kata lebih awam. Catat sebagai penyimpangan disengaja | – | – | Tidak diubah (disengaja) |
| D-08 | "Perlu diperiksa: Mati · langsung Tandai selesai" / "Ya · dinyalakan Nico" / "🔒 terkunci saat menunggu diperiksa", "Pemeriksa: …" | Tidak tampil (`needsReview`, `reviewer` ada di DTO, alur Periksa belum ada; form mengirim `needsReview: false` saja, KB-6) | `task.dto.ts:102-103`, `server/api/app-tasks.write.ts:24` | Tampilkan bersama alur Periksa | S | S4 | Belum (S4) |
| D-09 | Tombol "Minta diperiksa" (⑨), banner "Dodi meminta Anda memeriksa tugas ini" + "Setujui" / "Kembalikan" (⑩), modal Kembalikan dengan Pilih cepat + Alasan* (⑪ kiri) | `PrimaryAction` sudah punya `requestReview`/`approve`, tetapi rute workflow hanya `start`, `unstart`, `complete`, `reopen`, `cancel`; `NextStepBar` hanya menggambar `start`/`complete` | `server/access/task-flow.policy.ts:77-83`, `server/api/app-tasks.workflow.ts:43-70`, `NextStepBar.tsx` | Satu paket S4: rute + tombol + `TaskStatusBanner` varian "menunggu diperiksa" + modal Kembalikan; versi Member tanpa tombol dengan teks "Tugas Anda menunggu Pengelola atau Admin…" | L | S4 | Belum (S4) |
| D-10 | "Bukti 1" + "+ Lampirkan bukti", "Bukti dari Dodi 2" | Belum ada | – | Bagian Bukti di bawah Langkah-langkah (storage `storageEnabled()` → 503 bila mati) | M | S5 | Belum (S5) |
| D-11 | "Menahan 1 tugas (#16)" / label "Tertahan" | Belum ada (`HEADER_LABELS` sengaja tanpa `blocked`) | `TaskHeader.tsx:23-24` | Bersama fitur ketergantungan | M | S5 | Belum (S5) |
| D-12 | Tag di panel | Belum ada (tidak ada tag di DTO) | – | Bersama fitur Tag (SCR-TUGAS-12) | M | S5 | Belum (S5) |
| D-13 | Peringatan "Lead sendiri yang mengerjakan. Tambahkan pengelola kedua supaya ada pemeriksa di proyek." (⑨) | Belum ada | – | Bagian dari alur Periksa (butuh aturan pemeriksa) | S | S4 | Belum (S4) |

Catatan positif (sudah sesuai, tidak perlu tindakan): tombol utama dari `primary` server (Mulai kerjakan / Tandai selesai, plus "Tandai selesai" langsung dari Belum dikerjakan — T-A4); "Buka lagi" pada Selesai dengan modal alasan; "Pulihkan" pada Dibatalkan; label Terlambat/Mandek/Dibuka lagi; hapus T1 dengan Urungkan lalu kembali ke daftar asal (`task-detail.tsx:67`); judul membungkus penuh (`WRAP_ANYWHERE`). `unstart` ada di API (`app/lib/tasks-api.ts:182`) tetapi tidak dipakai UI — wireframe juga tidak menggambarnya, jadi tidak dihitung sebagai selisih.

## B. Tab Tugas proyek (SCR-PROYEK-09)

| # | Wireframe | Kode sekarang | Lokasi | Usulan | Ukuran | Kapan | Status |
|---|---|---|---|---|---|---|---|
| P-01 | Tombol "+ Tugas baru" | "Tambah tugas"; halaman Tugas dan menu "+ Tambah" memakai "Tugas baru" | `tasks.copy.ts:59, 115, 153` (`PROJECT_TAB_COPY.create`) | Samakan → "Tugas baru" (satu nama untuk satu aksi, UX §6) | S | sekarang | Selesai `b3558a87` (juga tombol keadaan kosong) |
| P-02 | Saringan cepat `Semua | Tugas saya | Terlambat | Menunggu diperiksa saya` | Chip status (Aktif/Belum/Sedang/Selesai/Dibatalkan) + pilihan Orang ("Saya"), Tenggat ("Terlambat"), Prioritas, cari, urut. Tiga dari empat bisa dicapai, tetapi butuh dua pilihan | `TaskFilters.tsx:59-131`, `TaskFilterSelects.tsx:24-30`, `app/lib/tasks-filter-slugs.ts:39-46` | Opsi konservatif: tambah 3 preset (Semua / Tugas saya / Terlambat) sebagai `SegmentedControl` hanya saat `locked`, yang mengisi parameter URL yang sudah ada; "Menunggu diperiksa saya" menyusul S4. Putuskan bersama H-G9 (chip status L1) agar baris saringan tidak terlalu ramai | S | sekarang (3) / S4 (1) | 3 preset selesai `9921cd8d`; "Menunggu diperiksa saya" belum (S4) |
| P-03 | Kolom #, Tugas, **Jenis**, Status, Prioritas, Mengerjakan, Tenggat, Langkah berikutnya | Tugas (nomor kecil di bawah judul, H-G10), Status (+ tombol langkah), Mengerjakan, Tenggat, Prioritas — **tanpa Jenis** | `app/components/tasks/TaskTable.tsx:15-70` | Tambah kolom Jenis `visibleFrom="md"`. `kind` hanya ada di `TaskDetail` (`task.dto.ts:100`), belum di `TaskListItem`, jadi perlu `kind.name` di query daftar (`cardColumns`, `server/task/task.sql.ts`) — berkas server milik S4 | S–M | sekarang | Selesai `52a88df3` (tab proyek saja, dari `md`; halaman Tugas tetap 5 kolom) |
| P-04 | Kolom terpisah "Langkah berikutnya" dengan tombol baris | Tombol langkah digabung di sel Status | `TaskTable.tsx:22-30` | Tidak perlu diubah: hemat lebar, tombol tetap ada. Catat sebagai penyimpangan disengaja | – | – | Tidak diubah (disengaja) |
| P-05 | Tombol baris "Lihat" (dan untuk Member pada tugas orang lain) | Baris/judul adalah tautan; tidak ada tombol "Lihat" | `TaskTable.tsx:20-30` | Tidak perlu diubah: judul bertautan sudah memenuhi; tambah "Lihat" hanya bila uji pengguna menunjukkan orang tidak tahu judul bisa diklik | – | setelah uji pengguna | Belum (setelah uji pengguna) |
| P-06 | `List | Papan` | Tidak ada Papan di mana pun (komentar `TaskFilters.tsx:3`) | – | Papan (SCR-TUGAS-03) satu paket untuk halaman Tugas dan tab proyek | L | pasca MVP | Belum (pasca MVP) |
| P-07 | Tombol "Minta diperiksa"/"Periksa", label "Menunggu diperiksa saya", "Tertahan oleh #12", "⏰ Terlambat 2 hari" | Hanya Mulai kerjakan / Tandai selesai; label Terlambat tanpa jumlah hari | `NextStepButton.tsx`, `TaskLabelChip` | Periksa & Tertahan menunggu S4/S5. jumlah hari sudah ada: kolom Tenggat memakai `DateText` yang menulis "terlambat N hari" (`app/components/ui/DateText.tsx:29`), jadi yang tersisa hanya Periksa & Tertahan | S | S4 | Belum (S4) |

Catatan positif: judul tab `h2` (`Title order={2} size="h3"`), guard sendiri di loader (bukan hanya layout), tombol buat hanya bila `project.can.createTask` (Pemantau tidak melihatnya), daftar kosong memakai `TaskEmpty`, tes `tests/ui/project-tasks-tab.test.tsx`.

## C. Pengecekan visual
Belum dilakukan (audit statis + SSR). Sisa H-C1 "pengecekan visual di browser" tetap terbuka; urutan yang disarankan setelah D-01: detail tugas pada 375 px skala 1,5 (panel fakta turun ke bawah, tombol langkah membungkus).

## D. Urutan kerja yang disarankan (untuk pemilik Tugas setelah gelombang SEDANG)
1. D-06 + P-01 (copy, satu commit) — S.
2. D-02 + D-03 + D-04 — S.
3. P-03 kolom Jenis — S.
4. D-01 panel fakta samping — M (dengan DOM test: panel tampil di `md`, satu kolom di bawahnya).
5. P-02 preset saringan — S, setelah keputusan H-G9.
6. Paket S4: D-08, D-09, D-13, P-07 (Periksa); paket S5: D-10, D-11, D-12.
