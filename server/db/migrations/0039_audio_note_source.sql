-- Why: Meeting recordings need an audio note source with consent, a transcription slot adapter and per-minute pricing for speech-to-text
-- destructive-ok: Only CHECK constraints are dropped and re-added wider; no data is removed
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_feature_check";--> statement-breakpoint
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_adapter_check";--> statement-breakpoint
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_preset_check";--> statement-breakpoint
ALTER TABLE "event_note_source" DROP CONSTRAINT IF EXISTS "event_note_source_kind_check";--> statement-breakpoint
ALTER TABLE "ai_model_price" ADD COLUMN IF NOT EXISTS "usd_per_audio_minute" numeric(12, 6);--> statement-breakpoint
ALTER TABLE "ai_usage_event" ADD COLUMN IF NOT EXISTS "audio_seconds" integer;--> statement-breakpoint
ALTER TABLE "event_note_source" ADD COLUMN IF NOT EXISTS "duration_seconds" integer;--> statement-breakpoint
ALTER TABLE "event_note_source" ADD COLUMN IF NOT EXISTS "language" text;--> statement-breakpoint
ALTER TABLE "event_note_source" ADD COLUMN IF NOT EXISTS "consent_confirmed_by" text;--> statement-breakpoint
ALTER TABLE "event_note_source" ADD COLUMN IF NOT EXISTS "consent_confirmed_at" timestamp with time zone;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_note_source" ADD CONSTRAINT "event_note_source_consent_confirmed_by_user_id_fk" FOREIGN KEY ("consent_confirmed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_feature_check" CHECK ("ai_provider_slot"."feature" in ('default', 'task_draft', 'project_draft', 'meeting_photo', 'meeting_outcomes', 'meeting_audio', 'assistant'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_adapter_check" CHECK ("ai_provider_slot"."adapter" in ('anthropic_messages', 'openai_chat', 'openai_transcription'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_preset_check" CHECK ("ai_provider_slot"."preset" in ('anthropic', 'openrouter', 'openai', 'gemini', 'deepseek', 'ollama', 'groq', 'custom'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_note_source" ADD CONSTRAINT "event_note_source_audio_consent_check" CHECK ("event_note_source"."kind" <> 'audio' OR "event_note_source"."consent_confirmed_at" IS NOT NULL);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_note_source" ADD CONSTRAINT "event_note_source_kind_check" CHECK ("event_note_source"."kind" in ('photo', 'audio'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;