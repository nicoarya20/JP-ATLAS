-- Why: Company AI gateways differ in which auth header they expect, so each slot can now choose it; null keeps the automatic choice
ALTER TABLE "ai_provider_slot" ADD COLUMN IF NOT EXISTS "auth_header" text;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_provider_slot" ADD CONSTRAINT "ai_provider_slot_auth_header_check" CHECK ("ai_provider_slot"."auth_header" in ('x-api-key', 'bearer'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;