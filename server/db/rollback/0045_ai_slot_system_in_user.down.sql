-- Why: manual schema rollback of 0045_ai_slot_system_in_user (per-slot compatibility mode); idempotent.
-- Slots that had the mode on go back to sending `system` normally; nothing else is lost.
-- After running this, remove the journal row so db:migrate can re-apply 0045:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796289665145;
ALTER TABLE "ai_provider_slot" DROP COLUMN IF EXISTS "system_in_user";
