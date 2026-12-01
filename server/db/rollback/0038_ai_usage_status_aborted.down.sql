-- Why: manual schema rollback of 0038_ai_usage_status_aborted (AI Phase D); idempotent.
-- Aborted ledger rows are reclassified as 'error' first, otherwise the narrower CHECK cannot be restored.
-- After running this, remove the journal row so db:migrate can re-apply 0038 (value from meta/_journal.json `when`):
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796099059440;
UPDATE "ai_usage_event" SET "status" = 'error' WHERE "status" = 'aborted';
ALTER TABLE "ai_usage_event" DROP CONSTRAINT IF EXISTS "ai_usage_event_status_check";
DO $$ BEGIN
	ALTER TABLE "ai_usage_event" ADD CONSTRAINT "ai_usage_event_status_check" CHECK ("ai_usage_event"."status" in ('ok', 'error'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;
