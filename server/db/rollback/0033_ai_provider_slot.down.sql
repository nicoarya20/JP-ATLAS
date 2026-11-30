-- Why: manual schema rollback of 0033_ai_provider_slot (AI Phase A); idempotent.
-- Drops the DB-stored AI provider settings. The AI features fall back to the SIMPLE_PM_AI* env vars
-- (the pre-0033 behaviour); the encrypted keys in the table are lost and must be entered again.
-- After running this, remove the journal row so db:migrate can re-apply 0033:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796031047459;
DROP TABLE IF EXISTS "ai_provider_slot";
