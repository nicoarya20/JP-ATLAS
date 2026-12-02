-- Why: manual schema rollback of 0042_ai_speaker_separation (Pemisah pembicara); idempotent.
-- The meeting_speakers slot and any assemblyai slot (and their encrypted keys) are deleted first, otherwise the narrower CHECKs cannot be restored.
-- Ledger rows for meeting_speakers stay (no CHECK there).
-- After running this, remove the journal row so db:migrate can re-apply 0042:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796197140967;
DELETE FROM "ai_provider_slot" WHERE "feature" = 'meeting_speakers' OR "adapter" = 'assemblyai_transcription' OR "preset" = 'assemblyai';
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_feature_check";
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_adapter_check";
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_preset_check";
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_feature_check" CHECK ("ai_provider_slot"."feature" in ('default', 'task_draft', 'project_draft', 'meeting_photo', 'meeting_outcomes', 'meeting_audio', 'assistant'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_adapter_check" CHECK ("ai_provider_slot"."adapter" in ('anthropic_messages', 'openai_chat', 'openai_transcription'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_preset_check" CHECK ("ai_provider_slot"."preset" in ('anthropic', 'openrouter', 'openai', 'gemini', 'deepseek', 'ollama', 'groq', 'custom'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;
