-- Why: manual schema rollback of 0031_event_outcomes (R14 §3.2, L3); idempotent, and safe to re-run
-- after 0018 is rolled back too (every event_note statement is guarded by IF EXISTS / to_regclass).
-- WARNING: every meeting outcome and every notes-photo record is dropped. Minutes waiting for their
-- outcomes to be confirmed fall back to 'draft' so the old CHECK (draft, confirmed) can hold again.
-- Photos already uploaded under the `events/` storage prefix are NOT removed by this script; list
-- them first (SELECT storage_key FROM event_note_source WHERE storage_key IS NOT NULL) and delete
-- them from the bucket by hand.
-- After running this, remove the journal row so db:migrate can re-apply 0031:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796022590681;
DO $$ BEGIN IF to_regclass('public.event_note') IS NOT NULL THEN UPDATE "event_note" SET "status" = 'draft' WHERE "status" = 'waiting_confirm'; END IF; END $$;
ALTER TABLE IF EXISTS "event_note" DROP CONSTRAINT IF EXISTS "event_note_status_check";
ALTER TABLE IF EXISTS "event_note" ADD CONSTRAINT "event_note_status_check" CHECK ("event_note"."status" in ('draft', 'confirmed'));
DROP TABLE IF EXISTS "event_outcome";
DROP TABLE IF EXISTS "event_note_source";
ALTER TABLE IF EXISTS "event_note" DROP CONSTRAINT IF EXISTS "event_note_confirmed_by_user_id_fk";
ALTER TABLE IF EXISTS "event_note" DROP COLUMN IF EXISTS "confirmed_at";
ALTER TABLE IF EXISTS "event_note" DROP COLUMN IF EXISTS "confirmed_by";
ALTER TABLE IF EXISTS "event_note" DROP COLUMN IF EXISTS "extracted_version";
ALTER TABLE IF EXISTS "event_note" DROP COLUMN IF EXISTS "outcomes_revision";
