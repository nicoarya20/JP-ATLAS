-- Why: Status tahapan kini diturunkan otomatis dari tugasnya saat dibaca (H-B10); kolom ini menandai tahapan yang statusnya ditimpa manual oleh Pengelola
ALTER TABLE "project_phase" ADD COLUMN IF NOT EXISTS "status_manual" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Why: sebelum H-B10 setiap status selain "Belum mulai" dipasang tangan oleh Pengelola; menandainya sebagai
-- timpaan manual menjaga apa yang sudah mereka atur (tahapan yang tak pernah disentuh langsung ikut otomatis).
UPDATE "project_phase" SET "status_manual" = true WHERE "status" <> 'not_started' AND "status_manual" = false;
