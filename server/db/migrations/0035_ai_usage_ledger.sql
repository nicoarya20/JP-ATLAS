-- Why: Phase B needs a per-attempt AI ledger, model prices and a policy row so super-admins can see cost and set daily limits
CREATE TABLE IF NOT EXISTS "ai_model_price" (
	"id" text PRIMARY KEY NOT NULL,
	"model" text NOT NULL,
	"input_usd_per_mtok" numeric(12, 4) NOT NULL,
	"output_usd_per_mtok" numeric(12, 4) NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_model_price_model_key" UNIQUE("model")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_policy" (
	"id" text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	"feature_daily_calls" jsonb,
	"global_daily_token_cap" bigint,
	"assistant_daily_messages" jsonb DEFAULT '{"member":30,"project_manager":60,"admin":100,"super-admin":100}'::jsonb NOT NULL,
	"assistant_retention_days" integer DEFAULT 30 NOT NULL,
	"assistant_tone" text,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_policy_singleton_check" CHECK ("ai_policy"."id" = 'singleton')
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_turn" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"feature" text NOT NULL,
	"conversation_id" text,
	"status" text DEFAULT 'admitted' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_turn_status_check" CHECK ("ai_turn"."status" in ('admitted', 'ok', 'error'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_usage_event" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"feature" text NOT NULL,
	"slot_id" text,
	"slot_role" text NOT NULL,
	"adapter" text NOT NULL,
	"model" text NOT NULL,
	"source" text NOT NULL,
	"user_id" text,
	"turn_id" text,
	"attempt" integer DEFAULT 1 NOT NULL,
	"status" text NOT NULL,
	"failure_kind" text,
	"http_status" integer,
	"latency_ms" integer NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"cost_usd" numeric(12, 6),
	CONSTRAINT "ai_usage_event_slot_role_check" CHECK ("ai_usage_event"."slot_role" in ('primary', 'backup', 'env')),
	CONSTRAINT "ai_usage_event_source_check" CHECK ("ai_usage_event"."source" in ('feature', 'test', 'assistant')),
	CONSTRAINT "ai_usage_event_status_check" CHECK ("ai_usage_event"."status" in ('ok', 'error'))
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_model_price" ADD CONSTRAINT "ai_model_price_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_policy" ADD CONSTRAINT "ai_policy_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_turn" ADD CONSTRAINT "ai_turn_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_usage_event" ADD CONSTRAINT "ai_usage_event_slot_id_ai_provider_slot_id_fk" FOREIGN KEY ("slot_id") REFERENCES "public"."ai_provider_slot"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_usage_event" ADD CONSTRAINT "ai_usage_event_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_turn_user_feature_created_at_idx" ON "ai_turn" USING btree ("user_id","feature","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_usage_event_created_at_idx" ON "ai_usage_event" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_usage_event_feature_created_at_idx" ON "ai_usage_event" USING btree ("feature","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_usage_event_user_feature_created_at_idx" ON "ai_usage_event" USING btree ("user_id","feature","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_usage_event_error_created_at_idx" ON "ai_usage_event" USING btree ("created_at") WHERE "ai_usage_event"."status" = 'error';--> statement-breakpoint
-- Seed: the policy is one row the app only ever updates; all limits start off (null).
INSERT INTO "ai_policy" ("id") VALUES ('singleton') ON CONFLICT ("id") DO NOTHING;