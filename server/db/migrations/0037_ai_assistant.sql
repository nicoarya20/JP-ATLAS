-- Why: Phase D adds an in-app assistant with its own provider slot and per-user conversation history
-- destructive-ok: Only the feature CHECK on ai_provider_slot is dropped and re-added wider; no data is removed
CREATE TABLE IF NOT EXISTS "ai_conversation" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_message" (
	"id" text PRIMARY KEY NOT NULL,
	"conversation_id" text NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"status" text DEFAULT 'ok' NOT NULL,
	"tools" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_message_role_check" CHECK ("ai_message"."role" in ('user', 'assistant')),
	CONSTRAINT "ai_message_status_check" CHECK ("ai_message"."status" in ('ok', 'error', 'aborted'))
);
--> statement-breakpoint
ALTER TABLE "ai_provider_slot" DROP CONSTRAINT IF EXISTS "ai_provider_slot_feature_check";--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_conversation" ADD CONSTRAINT "ai_conversation_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_message" ADD CONSTRAINT "ai_message_conversation_id_ai_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."ai_conversation"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_conversation_user_last_message_idx" ON "ai_conversation" USING btree ("user_id","last_message_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_message_conversation_created_at_idx" ON "ai_message" USING btree ("conversation_id","created_at");--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_feature_check" CHECK ("ai_provider_slot"."feature" in ('default', 'task_draft', 'project_draft', 'meeting_photo', 'meeting_outcomes', 'assistant'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;