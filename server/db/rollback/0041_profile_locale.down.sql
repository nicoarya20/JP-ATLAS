-- Why: manual schema rollback of 0041_profile_locale; idempotent. Everyone falls back to Indonesian (the default).
-- After running this, remove the journal row so db:migrate can re-apply 0041:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796115434212;
ALTER TABLE "profile" DROP CONSTRAINT IF EXISTS "profile_locale_check";
ALTER TABLE "profile" DROP COLUMN IF EXISTS "locale";
