-- Why: manual schema rollback of 0030_phase_status_manual (R14 §3.2, L3); idempotent.
-- Drops the "status set by hand" marker. The stored `status` column stays as it was, so phases show
-- their last stored status again (the pre-H-B10 behaviour); which ones were derived is lost.
-- After running this, remove the journal row so db:migrate can re-apply 0030:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1795772885123;
ALTER TABLE "project_phase" DROP COLUMN IF EXISTS "status_manual";
