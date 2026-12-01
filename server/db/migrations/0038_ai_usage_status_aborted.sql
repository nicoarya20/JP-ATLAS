-- Why: Client-abort turns must be recorded as aborted, not error, so the usage report does not count them as provider failures
-- destructive-ok: CHECK constraint is dropped and re-added wider
ALTER TABLE "ai_usage_event" DROP CONSTRAINT IF EXISTS "ai_usage_event_status_check";--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_usage_event" ADD CONSTRAINT "ai_usage_event_status_check" CHECK ("ai_usage_event"."status" in ('ok', 'error', 'aborted'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;