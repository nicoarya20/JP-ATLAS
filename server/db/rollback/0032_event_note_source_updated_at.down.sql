-- Why: manual schema rollback of 0032_event_note_source_updated_at (R14 §3.2, L3); idempotent.
-- Drops the last-change time of meeting photos. A photo whose read died stays `pending` again and
-- cannot be retried (the pre-0032 behaviour); nothing else is lost.
-- After running this, remove the journal row so db:migrate can re-apply 0032:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796025756148;
ALTER TABLE "event_note_source" DROP COLUMN IF EXISTS "updated_at";
