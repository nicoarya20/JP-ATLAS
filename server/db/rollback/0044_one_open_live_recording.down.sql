-- Why: manual schema rollback of 0044_one_open_live_recording (one open live session per person and event); idempotent.
-- Only the partial unique index goes; sessions closed as failed by 0044 stay failed.
-- After running this, remove the journal row so db:migrate can re-apply 0044:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796201420730;
DROP INDEX IF EXISTS "event_note_source_one_live_idx";
