-- Why: Pengguna memilih bahasa tampilan (Indonesia/Inggris) dan pilihan itu harus ikut ke perangkat lain; default 'id' menjaga akun lama tetap berbahasa Indonesia
ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "locale" text DEFAULT 'id' NOT NULL;--> statement-breakpoint
-- Why: CHECK menjaga kolom hanya berisi bahasa yang didukung; dibungkus agar aman dijalankan ulang
DO $$ BEGIN
	ALTER TABLE "profile" ADD CONSTRAINT "profile_locale_check" CHECK ("profile"."locale" IN ('id','en'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;
