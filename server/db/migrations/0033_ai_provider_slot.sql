-- Why: AI provider settings move into the DB so a super-admin can change provider without a restart; env vars stay as the fallback
CREATE TABLE IF NOT EXISTS "ai_provider_slot" (
	"id" text PRIMARY KEY NOT NULL,
	"feature" text NOT NULL,
	"role" text DEFAULT 'primary' NOT NULL,
	"adapter" text NOT NULL,
	"preset" text NOT NULL,
	"base_url" text NOT NULL,
	"model" text NOT NULL,
	"key_ciphertext" text,
	"key_iv" text,
	"key_version" integer DEFAULT 1 NOT NULL,
	"key_last4" text,
	"timeout_ms" integer,
	"max_tokens" integer,
	"enabled" boolean DEFAULT true NOT NULL,
	"last_tested_at" timestamp with time zone,
	"last_test_ok" boolean,
	"last_test_reason" text,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_provider_slot_feature_role_key" UNIQUE("feature","role"),
	CONSTRAINT "ai_provider_slot_feature_check" CHECK ("ai_provider_slot"."feature" in ('default', 'task_draft', 'project_draft', 'meeting_photo', 'meeting_outcomes')),
	CONSTRAINT "ai_provider_slot_role_check" CHECK ("ai_provider_slot"."role" in ('primary', 'backup')),
	CONSTRAINT "ai_provider_slot_adapter_check" CHECK ("ai_provider_slot"."adapter" in ('anthropic_messages', 'openai_chat')),
	CONSTRAINT "ai_provider_slot_preset_check" CHECK ("ai_provider_slot"."preset" in ('anthropic', 'openrouter', 'openai', 'gemini', 'deepseek', 'ollama', 'custom'))
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;