# Ringkasan pekerjaan — 2 Desember 2026

Branch: `feature/record-fix` (berisi semua perubahan hari ini, sama dengan `feature/pm-events-outcomes` @ `6b6614bf`). Belum di-push.

## Yang sudah jadi

### 1. Rekam rapat langsung
- Tombol **Rekam rapat** di halaman notulensi, bisa sampai 3 jam.
- Rekaman dipotong otomatis di jeda hening dan dicicil ke server, jadi saat rapat selesai teksnya cepat jadi.
- Rekaman disimpan dulu di browser, jadi aman kalau internet putus.
- Di HP layar dijaga tetap menyala; ada peringatan kalau tidak bisa.
- Bisa "selesaikan dengan yang sudah terkirim" kalau ada bagian yang hilang.

### 2. Pemisahan pembicara (siapa bicara apa)
- Slot AI baru **Pemisah pembicara** (AssemblyAI) di `/dev/ai`, dengan tombol **Uji rekaman**.
- Transkrip diberi label "Pembicara 1/2/3", lalu bisa **diganti nama** (ada tombol putar untuk mengenali suaranya).
- Berlaku untuk rekaman live dan rekaman yang diunggah.
- Kalau AssemblyAI gagal, teks biasa dari Groq tetap ada. Kalau slot kosong, semuanya seperti dulu.
- Setelah dipakai, data di AssemblyAI langsung dihapus.

### 3. Putar ulang rekaman
- Rekaman bisa diputar dan digeser maju-mundur selama 30 hari.

### 4. Ekspor PDF notulensi
- Tombol **Ekspor PDF** di notulensi → halaman cetak → "Simpan sebagai PDF" dari browser.
- Hanya bisa setelah hasil rapat dikonfirmasi.
- Transkrip dan foto hanya ikut kalau dicentang.
- Ada catatan "Disusun dengan bantuan AI, ditinjau oleh … pada …".

### 5. Lain-lain
- Pesan tolak rekaman di atas 25 MB kini menyarankan **Rekam rapat**.
- Syarat data Groq sudah dicek: data **tidak dipakai untuk melatih AI**, tapi bisa disimpan 30 hari kecuali **Inference APIs ZDR** dinyalakan di akun Groq.

## Keputusan yang diambil
- Potongan rekaman dipotong di jeda hening; transkrip tampil utuh setelah rapat selesai.
- Dua perekam sekaligus: satu untuk teks, satu untuk putar ulang.
- Label pembicara diberi nama manual, tanpa sidik suara (data biometrik).
- Batas unggah 25 MB tetap.
- Ringkasan AI dari transkrip panjang (H-D3x) ditunda dulu.
- PDF lewat halaman cetak browser, tanpa library baru.

## Hasil pemeriksaan
- Tes otomatis: 9377 lulus, 0 gagal. Tes tampilan: 103 lulus.
- Typecheck: 0 error. Smoke test production dan binary: 48/48.
- Semua bagian sudah direview, temuannya sudah diperbaiki.

## Perlu diperhatikan
- **Belum dicoba di browser/HP sungguhan** — baru lewat tes otomatis. AssemblyAI belum pernah dipanggil sungguhan.
- **Deploy ke production wajib menjalankan `bun run db:migrate`** (ada 3 migrasi baru: 0042, 0043, 0044). Dev lokal otomatis.
- **Nyalakan Inference APIs ZDR** di console.groq.com › Settings › Data Controls (belum dikonfirmasi).
- Isi tarif AssemblyAI di halaman Pemakaian AI (sekarang "tarif belum diisi").
- Nomor halaman dan footer PDF hanya rapi di Chrome/Edge.

## Masih di daftar hutang (`HUTANG.md`)
- H-D3x ringkasan AI untuk transkrip panjang.
- H-D3y kolom harga per menit audio.
- H-D3v konversi rekaman besar di browser (dinilai ulang nanti).
- H-D3ab–H-D3ak: syarat data AssemblyAI, durasi rekaman di Chrome, uji Safari/iPhone, rekaman tidak bisa dilanjutkan setelah reload, kata dobel di titik potong, dua tab di acara yang sama, dan footer PDF di Firefox/Safari.
