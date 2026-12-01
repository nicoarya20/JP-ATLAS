-- Why: manual schema rollback of 0034_ai_provider_slot_auth_header; idempotent.
-- Drops the per-slot auth header choice. Slots go back to the automatic choice
-- (Anthropic Messages -> x-api-key, OpenAI Chat -> bearer); explicit choices are lost.
-- After running this, remove the journal row so db:migrate can re-apply 0034:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796089426251;
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_auth_header_check";
ALTER TABLE "ai_provider_slot" DROP COLUMN IF EXISTS "auth_header";
