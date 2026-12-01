-- Why: Phase C switches to a backup slot when the primary fails, and super-admins need a record of each switch
CREATE TABLE IF NOT EXISTS "ai_failover_event" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"feature" text NOT NULL,
	"turn_id" text,
	"from_slot_id" text,
	"to_slot_id" text,
	"failure_kind" text NOT NULL,
	"http_status" integer,
	"outcome" text NOT NULL,
	CONSTRAINT "ai_failover_event_outcome_check" CHECK ("ai_failover_event"."outcome" in ('recovered', 'exhausted'))
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_failover_event" ADD CONSTRAINT "ai_failover_event_from_slot_id_ai_provider_slot_id_fk" FOREIGN KEY ("from_slot_id") REFERENCES "public"."ai_provider_slot"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_failover_event" ADD CONSTRAINT "ai_failover_event_to_slot_id_ai_provider_slot_id_fk" FOREIGN KEY ("to_slot_id") REFERENCES "public"."ai_provider_slot"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_failover_event_created_at_idx" ON "ai_failover_event" USING btree ("created_at");