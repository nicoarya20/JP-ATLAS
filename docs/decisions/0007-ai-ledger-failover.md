# 0007 — Buku pemakaian AI, failover, dan Asisten

Dicatat 1 Desember 2026 (Fase B, C, D AI; rencana `docs/plans/ai-phase-bcd.md`). Kode yang menjalankannya: `server/ai/ai.run.ts`, `ai.chain.ts`, `ai.breaker.ts`, `ai.failover.ts`, `ai.usage.record.ts`, `ai.quota.ts`, `ai.policy.repo.ts`, `server/assistant/*`, `server/api/ai-ops.ts`, `server/api/app-assistant*.ts`, migrasi 0035 sampai 0037. Dokumen ini menjelaskan **kenapa**; apa yang dilakukan kode ada di kodenya.

## Konteks

Fase A memberi slot penyedia per fitur di database, tetapi tiap layanan memanggil penyedia sendiri-sendiri. Tidak ada catatan siapa memakai apa dan berapa biayanya, tidak ada batas harian, dan satu penyedia yang jatuh langsung membuat fitur gagal. Fase D menambah fitur baru yang boros token (Asisten), jadi ketiga hal itu harus ada lebih dulu.

## Keputusan

1. **Satu pintu: `ai.run.ts`.** Semua layanan memanggil `runTool`/`runStream`; urutannya kuota, rantai kandidat, pemutus sirkuit, adapter, buku. Layanan tidak lagi memanggil adapter langsung. Uji koneksi sengaja tetap memanggil slot pilihannya sendiri (tanpa kuota dan failover) dan menulis baris `source='test'`.
2. **Buku di Postgres (`ai_usage_event`), pemutus di memori.** Pemakaian harus tahan restart, bisa dijumlah per hari, per pengguna, per fitur, dan dipakai untuk kuota, jadi ia tabel. Baris tidak punya kolom isi, hanya metadata dan potret biaya (`cost_usd` memakai tarif saat itu; tarif kosong menghasilkan `null`, bukan nol). Status pemutus sebaliknya murni keadaan sesaat: kehilangannya saat restart hanya berarti satu-dua percobaan gagal lagi, dan menulisnya ke database akan menambah satu kueri di setiap panggilan. Ia disimpan di `globalThis` (`__simplePmAiBreaker`) karena bundle SSR membawa salinan kedua modul. Konsekuensinya: dengan beberapa replika tiap proses punya pemutusnya sendiri.
3. **Aturan failover.**
   - Pindah ke kandidat berikutnya hanya untuk `network`, `timeout`, `rate_limited`, dan `http_server` (`FAILOVER_KINDS` di `ai.failover.ts`), dan hanya sebelum ada delta yang terkirim ke klien (jawaban yang sudah separuh jalan tidak bisa diulang dari awal).
   - `auth` (401/403), `not_found`, `unsupported`, dan `http_client` adalah kesalahan konfigurasi pemilik. Slot ditandai **merah** (`hard`) sampai disimpan atau diuji ulang, dan panggilan tidak pindah, supaya kunci salah tidak tersembunyi di balik cadangan.
   - Pemutus: terbuka setelah `BREAKER_FAILURE_THRESHOLD` = 3 gagal beruntun, jeda awal `BREAKER_BASE_COOLDOWN_MS` = 30 detik, berlipat tiap probe gagal sampai `BREAKER_MAX_COOLDOWN_MS` = 300 detik, dan setengah-terbuka hanya meloloskan satu probe. Slot yang terbuka dilewati tanpa panggilan.
   - Urutan rantai: utama fitur, utama Default (atau env), cadangan fitur, cadangan Default; id slot kembar dibuang. Tiap perpindahan menulis `ai_failover_event` (`recovered` atau `exhausted`), dan tiap percobaan baris buku sendiri (`attempt` 1 = permintaan pengguna, 2 dan seterusnya = failover).
4. **Kuota fitur adalah batas lunak.** `admitCall` menghitung baris buku hari ini sebelum memanggil, tetapi baris ditulis fire-and-forget setelah panggilan. Beberapa permintaan paralel dari pengguna yang sama bisa sama-sama lolos hitungan sebelum baris pertama masuk, jadi batas bisa terlewati beberapa panggilan; batas token global juga hanya diperiksa sebelum panggilan. Ini diterima: menunggu tulisan buku, atau mengunci tiap panggilan, menambah latensi di jalur semua fitur demi presisi yang tidak dibutuhkan (batas ini untuk membendung biaya, bukan untuk penagihan). Hari dihitung di zona waktu tim.
5. **Giliran Asisten adalah batas tepat.** `admitTurn` (`assistant.turn.ts`) memegang `pg_advisory_xact_lock(hashtext(userId))`, menghitung baris `ai_turn` hari ini, lalu menyisipkan baris `admitted` dalam transaksi yang sama. Dua pesan bersamaan dari satu pengguna tidak bisa sama-sama lolos. Kita bayar kunci ini karena jatah pesan adalah janji yang terlihat pengguna ("pesan tersisa") dan tiap giliran mahal. Baris `ai_turn` tidak ikut dihapus oleh retensi percakapan, supaya jatah tidak bisa dikembalikan dengan menghapus percakapan.
6. **Asisten dua langkah.** Langkah 1 adalah panggilan tanpa stream dengan satu pemanggilan alat paksa (`plan_data_tools`, maksimal `PLAN_CALLS_MAX` = 4 panggilan) yang memilih alat baca-saja. Server menjalankannya sebagai pengguna itu lewat layanan yang sama dengan UI, jadi izin tidak bisa dilampaui, maksimal `TOOL_ROWS_MAX` = 20 baris per alat. Langkah 2 hanya mengalirkan teks jawaban dari data itu. Model tidak pernah memegang alat tulis dan tidak melihat data yang tidak boleh dilihat penggunanya. Aturan inti (angka hanya dari data, selain itu "tidak tahu") ada di `assistant.rules.ts`; nada dari `ai_policy` ditambahkan di bawahnya dengan prioritas lebih rendah dan tidak bisa menghapusnya. Tautan `[[tugas:ID]]`/`[[proyek:ID]]` hanya dipertahankan bila id-nya ada di data.
7. **Akses.** Semua role di `/app`. API key ditolak untuk seluruh `/api/app/assistant*` (`scopes.ts` null dan `PM_KEY_DENY`): jawabannya memakai data pribadi dan menghabiskan kuota, dan stream SSE bukan bentuk yang cocok untuk klien skrip. Rute pengelolaan (`/api/ai-providers/{usage,prices,policy,failovers}`) hanya untuk sesi Super-admin.
8. **Retensi.** Percakapan dan pesan dihapus setelah `assistant_retention_days` (30) sejak `last_message_at`, lewat penjadwal harian di `globalThis`. Buku pemakaian tidak punya retensi; itu dicatat sebagai hutang.

## Yang sengaja tidak dikerjakan

- **Suara** (masukan dan keluaran).
- Alat tulis untuk Asisten (membuat atau mengubah tugas), dan pencarian lintas percakapan.
- Pemutus bersama antar replika; status pemutus tidak masuk database.
- Batas lunak yang dibuat tepat untuk fitur biasa.
- Retensi atau pemangkasan `ai_usage_event` dan `ai_failover_event`.
- Tarif otomatis dari penyedia; tarif diisi manual oleh Super-admin.

## Dampak

Layanan baru yang memakai AI harus lewat `ai.run.ts`, kalau tidak pemakaiannya tak tercatat dan lolos kuota. Menambah jenis kegagalan baru berarti memutuskan masuk `FAILOVER_KINDS`, `HARD_KINDS`, atau keduanya tidak.
