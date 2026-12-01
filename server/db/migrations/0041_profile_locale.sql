-- Why: Pengguna memilih bahasa tampilan (Indonesia/Inggris) dan pilihan itu harus ikut ke perangkat lain; default 'id' menjaga akun lama tetap berbahasa Indonesia.
ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "locale" text NOT NULL DEFAULT 'id';
--> statement-breakpoint
-- Why: CHECK dibuat idempoten lewat blok DO agar migrasi aman dijalankan ulang; nilai di luar daftar akan merusak pemilihan bahasa SSR.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profile_locale_check') THEN
    ALTER TABLE "profile" ADD CONSTRAINT "profile_locale_check" CHECK ("locale" IN ('id','en'));
  END IF;
END $$;
