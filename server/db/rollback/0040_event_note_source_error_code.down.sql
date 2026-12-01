-- Why: manual schema rollback of 0040_event_note_source_error_code; idempotent. Failed recordings fall back to the generic reason.
-- After running this, remove the journal row so db:migrate can re-apply 0040:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796115374212;
ALTER TABLE "event_note_source" DROP COLUMN IF EXISTS "error_code";
