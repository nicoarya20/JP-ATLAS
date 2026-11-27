-- Why: manual schema rollback of 0029_team_time_zone (QC-09); idempotent.
-- Drops the team time zone setting: every reader falls back to APP_TIME_ZONE, else Asia/Jakarta,
-- which is exactly the behaviour before 0029. The stored choice (WIB/WITA/WIT) is lost.
-- After running this, remove the journal row so db:migrate can re-apply 0029:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1795794832177;
ALTER TABLE "app_setting" DROP COLUMN IF EXISTS "team_time_zone";
