# QA manual — Pengaturan lanjutan (P9 G-09)

> Dibuat 28 Nov 2026 (gelombang SISA-SEDANG, worker R2). Menutup G-09 di
> `tahapan-proyek/05-implementasi/audit/AUDIT-pengaturan-p9.md`. Uji otomatis yang menjaga
> perilaku yang sama tercantum di akhir tiap bagian; skenario di bawah adalah yang **tidak**
> bisa dibuktikan tes: tata letak di layar nyata dan alur ujung ke ujung dengan sesi asli.

## Persiapan

- Server lokal sendiri (bukan dev server orang lain): `PORT=<port bebas> bun run server/dev.ts`.
- Empat akun: **Member**, **Project Manager**, **Admin**, **Super-admin** (email di
  `SUPER_ADMIN_EMAILS`). Satu akun Member punya sandi (masuk email), satu lagi hanya Google bila
  Google aktif.
- Dua proyek aktif: **Proyek A** dikelola Member saja (pengelola tunggal), **Proyek B**
  dikelola Member dan PM.
- Lebar layar: **375 px**, **768 px**, **1024 px** (DevTools, mode perangkat).

Catat hasil tiap baris: ✅ / ❌ + tangkapan layar bila ❌.

## 1. Tiga ukuran teks (Pengaturan › Tampilan)

| # | Langkah | Harapan |
|---|---|---|
| 1.1 | Di `/app/settings` pilih **Normal**, lalu **Besar**, lalu **Sangat besar** | Tombol yang aktif bertuliskan "Dipakai sekarang"; tulisan seluruh aplikasi membesar 1 → 1,25 → 1,5 tanpa muat ulang |
| 1.2 | Ulangi 1.1 di 375, 768, 1024 px | Tidak ada gulir horizontal halaman; kartu Pengaturan satu kolom di 375 px; tombol tidak terpotong |
| 1.3 | Pada ukuran **Sangat besar**, buka `/app`, `/app/projects`, `/app/events/new`, `/dashboard/settings?tab=pemberitahuan` (Admin) | Sidebar/drawer tetap bisa dipakai; header halaman dan tombolnya membungkus ke baris baru, tidak keluar layar |
| 1.4 | Keluar, masuk lagi | Ukuran terakhir tetap dipakai (cookie `mk-text-size` + profil) |

Tes: `tests/dom/text-size-picker.test.tsx`, `tests/ui/settings-page.test.tsx`.

## 2. Dua saklar pemberitahuan (Pengaturan › Pemberitahuan)

| # | Langkah | Harapan |
|---|---|---|
| 2.1 | Member mematikan **Tampilkan kabar terbaru di Inbox** | Saklar langsung berubah, notifikasi "Pemberitahuan diperbarui."; muat ulang → tetap mati |
| 2.2 | PM mengomentari tugas di Proyek B yang diikuti Member | Member **tidak** mendapat kartu kabar; kartu "Perlu Anda tanggapi" (mis. ditugaskan) tetap datang |
| 2.3 | Member mematikan **Ingatkan saya sebelum acara**, lalu PM membuat acara 35 menit lagi dengan Member sebagai peserta | Tidak ada kartu pengingat untuk Member; peserta lain tetap mendapatkannya |
| 2.4 | Putuskan jaringan (DevTools offline), balik saklar | Saklar kembali ke posisi semula dan muncul pesan "Gagal menyimpan pemberitahuan" |

Tes: `tests/ui/notifications-card.test.tsx`, `tests/api/profile-notifications.test.ts`.

## 3. Pengaturan tim (Admin, M09 / G-07, G-08)

| # | Langkah | Harapan |
|---|---|---|
| 3.1 | Admin membuka `/app/settings` | Ada kartu **Pengaturan tim** dengan tombol "Atur pengingat acara untuk tim"; Member dan PM tidak melihatnya |
| 3.2 | Klik tombol itu | Terbuka `/dashboard/settings?tab=pemberitahuan`, data nyata (bukan "Pratinjau") |
| 3.3 | Matikan **Kabar terbaru di Inbox**, centang **1 jam sebelum**, copot **30 menit sebelum**, Simpan | Tombol berputar saat menyimpan, notifikasi "Bawaan pemberitahuan tim disimpan."; `/dashboard/activity` mencatat "Pemberitahuan tim" |
| 3.4 | Akun baru (belum pernah menyentuh saklar) membuka `/app/settings` | Saklar kabar terbaru **Mati** (mengikuti bawaan tim) |
| 3.5 | Member dari 2.1 yang sudah memilih sendiri, dan Member lain yang menyalakan kabar terbaru sendiri | Pilihan pribadi tetap: bawaan tim tidak menimpa siapa pun yang sudah memilih |
| 3.6 | Siapa pun membuka `/app/events/new` › Tambahkan rincian | Pengingat **1 hari** dan **1 jam** tercentang; kotak "30 menit sebelum" tetap ada tanpa centang; mencopot "1 jam" tidak menghilangkan kotaknya |
| 3.7 | Buka acara lama yang dibuat sebelum 3.3 (Ubah acara) | Pengingatnya tidak berubah |
| 3.8 | Centang lima pengingat | Kotak keenam tidak bisa dicentang |
| 3.9 | Ulangi 3.2–3.8 di 375 px | Saklar dan kotak centang tidak keluar layar, tombol Simpan bisa ditekan |

Tes: `tests/api/settings-team-notifications.test.ts`, `tests/dom/team-notifications-form.test.tsx`,
`tests/dom/event-form-reminders.test.tsx`, `tests/app/event-new-loader.test.ts`,
`tests/notification/recipients.test.ts`.

## 4. Hapus akun sendiri (G-03, semua peran)

| # | Langkah | Harapan |
|---|---|---|
| 4.1 | Member, PM, Admin masing-masing membuka Pengaturan › Keamanan dan perangkat | Kartu **Hapus akun** ada untuk semuanya |
| 4.2 | Member (pengelola tunggal Proyek A) menekan "Hapus akun saya…" | Dialog "Akun belum bisa dihapus" mendaftar **Proyek A** sebagai tautan; tidak ada formulir hapus |
| 4.3 | Jadikan PM pengelola kedua Proyek A, ulangi | Formulir T3: tombol merah mati sampai email diketik (huruf besar/kecil tidak dihitung) **dan** sandi diisi untuk akun bersandi |
| 4.4 | Konfirmasi | Akun terhapus, diarahkan ke `/login`, tidak bisa masuk lagi; Proyek A tetap ada dengan PM sebagai pengelola |
| 4.5 | Super-admin impersonasi seorang Member, buka Pengaturan | Kartu Hapus akun **tidak** ada; panggilan langsung `POST /api/auth/delete-user` ditolak 403 `DELETE_ACCOUNT_FORBIDDEN` |
| 4.6 | Ulangi 4.2–4.3 di 375 px | Dialog penuh lebar, tombol tidak terpotong |

Tes: `tests/account/self-delete.test.ts`, `tests/ui/settings-page.test.tsx`,
`tests/dom/settings-account.test.tsx`, `tests/ui/delete-account.test.tsx`.

## 5. Admin: hapus pengguna dan lencana Nonaktif (G-04 / H-I1, H-I2)

| # | Langkah | Harapan |
|---|---|---|
| 5.1 | Super-admin di `/dashboard/users` memilih **Hapus permanen** untuk Member pengelola tunggal Proyek A | Muncul peringatan "masih Pengelola tunggal" dengan daftar proyek dan tombol "Buka halaman Proyek"; tidak ada yang terhapus |
| 5.2 | Setelah pengelola dialihkan, ulangi | Dialog T3: email orang itu harus diketik sebelum "Hapus permanen" aktif |
| 5.3 | Admin menonaktifkan seorang pengguna lewat "Nonaktifkan akun…" | Lencana abu **Nonaktif** di tabel desktop, kartu mobile (375 px), dan laci detail |
| 5.4 | Admin memblokir pengguna lain lewat "Blokir akun" | Lencana merah **Diblokir**, berbeda dari 5.3 |
| 5.5 | "Buka blokir" pada akun 5.3 | Lencana kembali **Aktif** |

Tes: `tests/api/admin-users.sole-manager.test.ts`, `tests/ui/sole-manager-warning.test.tsx`,
`tests/dom/delete-user-form.test.tsx`, `tests/ui/user-status-badge.test.tsx`.

## 6. Penutup

- `bun run smoke:prod:local` hijau setelah perubahan server.
- Catat temuan di HUTANG.md bagian H-H (lewat koordinator).
