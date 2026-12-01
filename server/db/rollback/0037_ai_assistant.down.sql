-- Why: manual schema rollback of 0037_ai_assistant (AI Phase D); idempotent.
-- Drops assistant conversations and messages and narrows the slot feature CHECK back to the
-- pre-0037 list. The `assistant` provider slot (and its encrypted key) is deleted first, otherwise
-- the old CHECK cannot be restored. Ledger and turn rows for `assistant` stay (no CHECK there).
-- After running this, remove the journal row so db:migrate can re-apply 0037:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796096287978;
DROP TABLE IF EXISTS "ai_message";
DROP TABLE IF EXISTS "ai_conversation";
DELETE FROM "ai_provider_slot" WHERE "feature" = 'assistant';
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_feature_check";
ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_feature_check" CHECK ("ai_provider_slot"."feature" in ('default', 'task_draft', 'project_draft', 'meeting_photo', 'meeting_outcomes'));
