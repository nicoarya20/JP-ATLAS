-- Why: manual schema rollback of 0039_audio_note_source (meeting audio); idempotent.
-- Audio note sources, the meeting_audio slot and groq/transcription slots are deleted first, otherwise the narrower CHECKs cannot be restored.
-- After running this, remove the journal row so db:migrate can re-apply 0039:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796114392762;
DELETE FROM "event_note_source" WHERE "kind" = 'audio';
DELETE FROM "ai_provider_slot" WHERE "feature" = 'meeting_audio' OR "adapter" = 'openai_transcription' OR "preset" = 'groq';
ALTER TABLE "event_note_source" DROP CONSTRAINT IF EXISTS "event_note_source_audio_consent_check";
ALTER TABLE "event_note_source" DROP CONSTRAINT IF EXISTS "event_note_source_kind_check";
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_feature_check";
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_adapter_check";
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_preset_check";
ALTER TABLE "event_note_source" DROP COLUMN IF EXISTS "consent_confirmed_at";
ALTER TABLE "event_note_source" DROP COLUMN IF EXISTS "consent_confirmed_by";
ALTER TABLE "event_note_source" DROP COLUMN IF EXISTS "language";
ALTER TABLE "event_note_source" DROP COLUMN IF EXISTS "duration_seconds";
ALTER TABLE "ai_usage_event" DROP COLUMN IF EXISTS "audio_seconds";
ALTER TABLE "ai_model_price" DROP COLUMN IF EXISTS "usd_per_audio_minute";
DO $$ BEGIN
	ALTER TABLE "event_note_source" ADD CONSTRAINT "event_note_source_kind_check" CHECK ("event_note_source"."kind" in ('photo'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_feature_check" CHECK ("ai_provider_slot"."feature" in ('default', 'task_draft', 'project_draft', 'meeting_photo', 'meeting_outcomes', 'assistant'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_adapter_check" CHECK ("ai_provider_slot"."adapter" in ('anthropic_messages', 'openai_chat'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_preset_check" CHECK ("ai_provider_slot"."preset" in ('anthropic', 'openrouter', 'openai', 'gemini', 'deepseek', 'ollama', 'custom'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;
