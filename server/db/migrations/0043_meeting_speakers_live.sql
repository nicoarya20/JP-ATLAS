-- Why: Meeting recordings can now be separated by speaker and recorded live in the browser, so the source row keeps speaker results and live chunks need their own table
-- destructive-ok: Only the status CHECK is dropped and re-added wider; no data is removed
CREATE TABLE IF NOT EXISTS "event_note_live_chunk" (
	"id" text PRIMARY KEY NOT NULL,
	"source_id" text NOT NULL,
	"kind" text NOT NULL,
	"seq" integer NOT NULL,
	"storage_key" text,
	"byte_size" integer NOT NULL,
	"start_ms" integer,
	"status" text DEFAULT 'pending' NOT NULL,
	"transcript" text,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_note_live_chunk_kind_check" CHECK ("event_note_live_chunk"."kind" in ('piece', 'part')),
	CONSTRAINT "event_note_live_chunk_status_check" CHECK ("event_note_live_chunk"."status" in ('pending', 'done', 'failed')),
	CONSTRAINT "event_note_live_chunk_seq_check" CHECK ("event_note_live_chunk"."seq" >= 0)
);
--> statement-breakpoint
ALTER TABLE "event_note_source" DROP CONSTRAINT IF EXISTS "event_note_source_status_check";--> statement-breakpoint
ALTER TABLE "event_note_source" ADD COLUMN IF NOT EXISTS "origin" text DEFAULT 'upload' NOT NULL;--> statement-breakpoint
ALTER TABLE "event_note_source" ADD COLUMN IF NOT EXISTS "speakers_status" text;--> statement-breakpoint
ALTER TABLE "event_note_source" ADD COLUMN IF NOT EXISTS "speakers_error_code" text;--> statement-breakpoint
ALTER TABLE "event_note_source" ADD COLUMN IF NOT EXISTS "speakers_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_note_source" ADD COLUMN IF NOT EXISTS "utterances" jsonb;--> statement-breakpoint
ALTER TABLE "event_note_source" ADD COLUMN IF NOT EXISTS "speaker_count" integer;--> statement-breakpoint
ALTER TABLE "event_note_source" ADD COLUMN IF NOT EXISTS "speaker_names" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_note_live_chunk" ADD CONSTRAINT "event_note_live_chunk_source_id_event_note_source_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."event_note_source"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "event_note_live_chunk_source_kind_seq_uidx" ON "event_note_live_chunk" USING btree ("source_id","kind","seq");--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_note_source" ADD CONSTRAINT "event_note_source_origin_check" CHECK ("event_note_source"."origin" in ('upload', 'live'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_note_source" ADD CONSTRAINT "event_note_source_speakers_status_check" CHECK ("event_note_source"."speakers_status" in ('pending', 'done', 'failed'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_note_source" ADD CONSTRAINT "event_note_source_status_check" CHECK ("event_note_source"."status" in ('pending', 'done', 'failed', 'recording'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;