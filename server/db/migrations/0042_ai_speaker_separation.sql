-- Why: Pemisah pembicara needs its own AI slot backed by AssemblyAI, so the slot CHECKs must accept the new feature, adapter and preset
-- destructive-ok: Only the slot CHECK constraints are dropped and re-added wider; no data is removed
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_feature_check";--> statement-breakpoint
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_adapter_check";--> statement-breakpoint
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_preset_check";--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_feature_check" CHECK ("ai_provider_slot"."feature" in ('default', 'task_draft', 'project_draft', 'meeting_photo', 'meeting_outcomes', 'meeting_audio', 'assistant', 'meeting_speakers'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_adapter_check" CHECK ("ai_provider_slot"."adapter" in ('anthropic_messages', 'openai_chat', 'openai_transcription', 'assemblyai_transcription'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_preset_check" CHECK ("ai_provider_slot"."preset" in ('anthropic', 'openrouter', 'openai', 'gemini', 'deepseek', 'ollama', 'groq', 'assemblyai', 'custom'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;