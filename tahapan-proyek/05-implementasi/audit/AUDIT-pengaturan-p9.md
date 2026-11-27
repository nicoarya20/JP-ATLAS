# Audit Pengaturan terhadap P9 (H-D6)

> 27 Nov 2026 · worker S8 (gelombang SEDANG) · audit kode statis pada `feature/desktop-ui-revamp@f6edcb93`.
> Rujukan: `rencana/P9-pengaturan-lanjutan.md` §4–§7. Halaman yang dicek: `/app/settings` (`app/routes/app/settings.tsx`) dan `/app/settings/profile` (`app/routes/app/settings-profile.tsx`). Perbaikan kecil yang ikut dikerjakan tercantum di bagian akhir.

## Ringkasan

| G | Isi | Status | Inti |
|---|---|---|---|
| G-01 | Lanjutan → "Keamanan dan perangkat" | **ada** | judul, urutan, kartu sesi/riwayat/kunci API sudah sesuai |
| G-02 | Pra-cek pengelola tunggal (server) | **ada** | satu query agregat, rute `GET /api/app/profile/delete-check` |
| G-03 | UI hapus akun (T3) | **ada** (28 Nov) | semua peran (keputusan pemilik 28 Nov), kecuali saat impersonasi; T3 + pra-cek tetap |
| G-04 | Penegakan server semua jalur | **ada** (28 Nov) | self-delete dan `DELETE /api/admin/users/:id` sama-sama menolak `409 SOLE_MANAGER` |
| G-05 | Saklar Pemberitahuan | **ada** | dua saklar, optimistik, kunci API ditolak untuk PUT |
| G-06 | Efek saklar di Inbox | **ada** | kartu `info` membaca preferensi; kartu `action` tidak bisa dimatikan |
| G-07 | Pengaturan tim: pengingat bawaan (A8) | **ada** (28 Nov) | API + panel nyata + kartu tautan; pengingat = daftar menit; saklar = bawaan saja |
| G-08 | Form Event membaca bawaan tim | **ada** (28 Nov) | loader `event-new` membaca bawaan tim; server tetap memvalidasi |
| G-09 | QA tiga ukuran teks + dokumen | **sebagian** (28 Nov) | dokumen + tes DOM ada; uji manual di layar nyata belum dijalankan |

Skor awal 27 Nov: 4 ada · 3 sebagian · 2 belum. Setelah 28 Nov: 8 ada · 1 sebagian (G-09, tinggal dijalankan manual).

## Rincian

### G-01 — "Keamanan dan perangkat" · ada
- Judul dan deskripsi: `app/components/account/account.copy.ts:74-77` (`ADVANCED_COPY.title = 'Keamanan dan perangkat'`).
- Urutan isi sesuai §4: Sandi + Akun tertaut bila `emailAuthEnabled` → `SessionsCard` → `LoginHistoryCard` → `ApiKeysCard` → `DeleteAccountCard` (`app/components/account/AdvancedSettings.tsx:79-105`).
- `LoginHistoryCard` berupa daftar `Stack`, bukan tabel, jadi tidak perlu kartu mobile (`app/components/profile/LoginHistoryCard.tsx:25-46`).
- Urutan halaman (§4): Akun → Tampilan → Pemberitahuan → **Cuti** (tambahan P14, di luar P9) → Keluar → Keamanan dan perangkat (`settings.tsx:79-99`). Cocok, kecuali kartu "Pengaturan tim" (lihat G-07).

### G-02 — Pra-cek · ada
- `server/account/delete-precheck.ts:21` `getDeleteBlockers()`: proyek tidak di Sampah (`deletedAt IS NULL`), bukan status selesai/batal (`CLOSED_STATUSES`), pengguna lead atau `manager`, tidak ada pengelola lain; satu query.
- Rute: `server/api/app-profile.delete-check.ts` (P9 mengusulkan `/account/delete-check`; nama akhirnya `/profile/delete-check`, scope `null` di `server/api-keys/scopes.pm.ts:23-25`).
- Tes: `tests/account/delete-precheck.test.ts`.

### G-03 — UI hapus akun · sebagian
- Ada: `app/components/account/DeleteAccountCard.tsx` (T3 ketik email + sandi bila ada, `loading`, `notify.fail`, daftar proyek penghalang sebagai tautan, baris 13-80); tes `tests/ui/delete-account.test.tsx`.
- Sisa: `canDeleteAccount: canAccessDev(auth.role) && !auth.impersonatedBy` (`settings.tsx:63`) dan `DELETE_FORBIDDEN` di `server/account/delete-guard.ts:7-10` — hanya Super-admin. Ini default konservatif yang ditulis P9 sendiri ("sampai user menjawab P-1"). **Butuh keputusan pemilik:** buka untuk semua pengguna? (ukuran S: satu baris loader + guard + tes).

### G-04 — Penegakan server · sebagian
- Self-delete: `server/auth.ts:178` `deleteUser: { enabled: true, beforeDelete: guardSelfDelete }` → `SOLE_MANAGER` 409 sebelum ada efek samping (`delete-guard.ts:22-40`); tes `tests/account/self-delete.test.ts`.
- **Celah:** `databaseHooks.user.delete` hanya punya `after` (`server/auth.ts:94-97`), dan `DELETE /api/admin/users/:id` (`server/api/admin.ts:75-88`) memanggil `auth.api.removeUser` tanpa `getDeleteBlockers`. Super-admin bisa menghapus pengelola tunggal; proyeknya tetap ada dengan `lead_id` NULL (FK `SET NULL`), tidak ada yang bisa memeriksa tugasnya. P9 §5/§7 #1 meminta penolakan "untuk jalur apa pun".
- Usulan (S, milik pemegang `server/`): panggil `getDeleteBlockers(target.id)` di handler admin sebelum `removeUser`, balas `409 { code: 'SOLE_MANAGER' }` dengan `soleManagerMessage`; atau `databaseHooks.user.delete.before`. Tes di `tests/api/` jalur admin.

### G-05 — Saklar Pemberitahuan · ada
- `app/components/account/NotificationsCard.tsx` (optimistik `onMutate`, kembali + `notify` bila gagal), kopi `account.copy.ts:52-61` termasuk "Tugas yang perlu Anda tanggapi selalu tampil…".
- Server: `server/api/app-profile.notifications.ts`, `server/profile/notification-prefs.service.ts`; scope `PUT profile/notifications` ditolak untuk kunci API (`scopes.pm.ts:17-19`).
- Tes: `tests/ui/notifications-card.test.tsx`.

### G-06 — Efek di Inbox · ada
- `server/notification/notification.notify.ts:134` meneruskan `prefCategoryOf(kind)`; `notification.catalog.ts:192-195` mengembalikan `null` untuk kategori `action` (tidak bisa dimatikan); `notification.recipients.ts:108-124` join `notification_pref` hanya untuk lajur `info`.
- Catatan: pengingat acara (`emit.event.ts:32`, kind `event_reminder`) ikut aturan yang sama.

### G-07 — Pengaturan tim · sebagian
- Ada: penyimpanan `server/settings-notification-defaults.ts` (`getNotificationDefaults`/`upsertNotificationDefaults`, dua saklar + `defaultEventReminderMinutes`), kolom di `server/db/schema.app.ts`, tes `tests/settings-admin-policy.test.ts`.
- Belum:
  1. Panel Admin `app/components/admin/settings/pemberitahuan.tsx:1` masih `// PRATINJAU(P9 G-02)`: data contoh, tidak membaca/menyimpan apa pun (`panels.tsx:16` "Only Pemberitahuan … is still a preview").
  2. Tidak ada rute API yang membaca/menulis `getNotificationDefaults` (grep: hanya dipakai di modulnya sendiri), jadi tidak ada `audit()` `settings.team.update`.
  3. Aturan gabung "Admin mematikan → pengguna tidak bisa menyalakan" yang disebut di komentar `settings-notification-defaults.ts:8-9` belum diterapkan di `notification.recipients.ts`.
  4. Kartu tautan "Pengaturan tim" untuk Admin di `/app/settings` (§4 urut 4) tidak ada. Admin tetap bisa lewat NAV `/dashboard/settings`, jadi dampaknya rendah.
- Ukuran: M (API + panel + aturan gabung + tes). Bentuk data berbeda dari P9 (§5 meminta daftar menit `[1440,30]`; kode menyimpan **satu** angka `defaultEventReminderMinutes`) — perlu diputuskan sebelum G-08.

### G-08 — Form Event membaca bawaan · belum
- `app/lib/event-form.ts:63` `reminders: [...EVENT_REMINDER_OFFSETS_MIN]` (konstanta `[1440, 30]`, `server/pm/enums.ts:76`); loader `event-new` tidak membaca bawaan tim. Ukuran S setelah G-07 (milik pemegang Events).

### G-09 — QA · belum
- Tidak ada `docs/qa/pengaturan-lanjutan.md`. HUTANG H-D6 mencatat saklar tidak diubah saat QC 27 Nov.
- Yang sudah ada sebagai pengganti sebagian: `tests/ui/settings-page.test.tsx`, `tests/dom/text-size-picker.test.tsx` (baru, perilaku klik pemilih ukuran teks).
- Sisa: cek manual skala 1 / 1,25 / 1,5 di 375 / 768 / 1024 px, alur hapus akun ujung ke ujung dengan dua proyek, `smoke:prod`.

## `/app/settings/profile`
Di luar G-01..G-09 (P9 menganggap "Akun saya" sudah ada). Pemeriksaan singkat: `meta()` ada ("Ubah Profil — Simple PM"), loader memanggil `requireUser`, isi `ProfileEditForm`. SSR menunjukkan halaman ini satu-satunya di `/app` **tanpa `<h1>`** (judul `order={2}`); diperbaiki di gelombang ini (lihat bawah).

## Perbaikan kecil yang dikerjakan
- `app/components/account/ProfileEditForm.tsx`: judul + tautan kembali buatan sendiri diganti `PageHeader`, sehingga `/app/settings/profile` punya `<h1>` (LK-02); tes `tests/ui/profile-edit-form.test.tsx`.
- `tests/dom/text-size-picker.test.tsx` (baru): perilaku klik pemilih ukuran teks (bagian dari G-09).

Selisih G-03/G-04/G-07/G-08 tidak dikerjakan: ada di berkas `server/*` atau `app/components/admin/*` (milik worker lain di gelombang ini) atau butuh keputusan pemilik (G-03 P-1, bentuk data G-07).

## Penutupan 28 Nov 2026 (gelombang SISA-SEDANG, worker R2)
- **G-03:** `canDeleteAccount = !auth.impersonatedBy` (`app/routes/app/settings.tsx`); `guardSelfDelete` menolak impersonasi dengan `DELETE_ACCOUNT_FORBIDDEN` dan tidak lagi memeriksa peran (`server/account/delete-guard.ts`). Tes: `tests/account/self-delete.test.ts`, `tests/ui/settings-page.test.tsx`.
- **G-04 / H-I1:** `DELETE /api/admin/users/:id` memanggil `soleManagerBlockers` sebelum `removeUser` → `409 SOLE_MANAGER` + daftar proyek; dialog `/dashboard/users` menampilkan peringatan AD-17 lebih dulu dan kini T3 (ketik email). Tes: `tests/api/admin-users.sole-manager.test.ts`, `tests/dom/delete-user-form.test.tsx`.
- **G-07:** `GET/PUT /api/settings/team-notifications` (Admin + Super-admin, `audit()` `settings.team_notifications.update`, scope `settings:read/write`), panel `app/components/admin/settings/pemberitahuan.panel.tsx`, kartu "Pengaturan tim" di `/app/settings`. Bentuk data: `eventReminderMinutes: number[]` di kolom JSONB yang sama (tanpa migrasi; baris lama `defaultEventReminderMinutes` dibaca sebagai daftar satu isi). Butir 3 di atas (aturan gabung) diganti keputusan pemilik 28 Nov: saklar Admin **bawaan saja** — berlaku untuk yang belum memilih, pilihan pribadi menang (`notification.recipients.ts` + `notification-prefs.service.ts`, satu fungsi `categoryDefault`).
- **G-08:** `app/routes/app/event-new.tsx` meneruskan `team.eventReminderMinutes` ke `newEventValues`; kotak pengingat = pasangan bawaan + nilai awal form, jadi bawaan tim selalu bisa dicopot.
- **G-09:** `docs/qa/pengaturan-lanjutan.md` + `tests/dom/settings-account.test.tsx`, `tests/dom/team-notifications-form.test.tsx`, `tests/dom/event-form-reminders.test.tsx`. Sisa: menjalankan skenario manual di 375/768/1024 px.
