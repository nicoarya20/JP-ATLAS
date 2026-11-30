-- Why: Hasil rapat (Putaran 1): AI memilah notulensi jadi usulan tugas/keputusan/info/pertanyaan yang dikonfirmasi manusia, dan foto notulensi disimpan sementara untuk dibaca; notulensi butuh status menunggu konfirmasi
-- destructive-ok: DROP hanya melepas CHECK event_note_status_check lama untuk dipasang ulang dengan nilai waiting_confirm tambahan; tidak ada data hilang.
CREATE TABLE IF NOT EXISTS "event_note_source" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text,
	"kind" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"storage_key" text,
	"mime" text NOT NULL,
	"byte_size" integer NOT NULL,
	"transcript" text,
	"uploaded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"delete_raw_after" timestamp with time zone NOT NULL,
	CONSTRAINT "event_note_source_kind_check" CHECK ("event_note_source"."kind" in ('photo')),
	CONSTRAINT "event_note_source_status_check" CHECK ("event_note_source"."status" in ('pending', 'done', 'failed'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "event_outcome" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"kind" text NOT NULL,
	"position" integer NOT NULL,
	"text" text NOT NULL,
	"evidence_quote" text,
	"assignee_id" text,
	"assignee_heard" text,
	"due_date" date,
	"status" text DEFAULT 'draft' NOT NULL,
	"task_id" text,
	"confirmed_by" text,
	"confirmed_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_outcome_kind_check" CHECK ("event_outcome"."kind" in ('task', 'decision', 'info', 'question')),
	CONSTRAINT "event_outcome_status_check" CHECK ("event_outcome"."status" in ('draft', 'confirmed', 'discarded')),
	CONSTRAINT "event_outcome_task_kind_check" CHECK ("event_outcome"."kind" = 'task' OR "event_outcome"."task_id" IS NULL),
	CONSTRAINT "event_outcome_confirmed_at_check" CHECK ("event_outcome"."status" <> 'confirmed' OR "event_outcome"."confirmed_at" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "event_note" DROP CONSTRAINT IF EXISTS "event_note_status_check";--> statement-breakpoint
ALTER TABLE "event_note" ADD COLUMN IF NOT EXISTS "outcomes_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "event_note" ADD COLUMN IF NOT EXISTS "extracted_version" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_note" ADD COLUMN IF NOT EXISTS "confirmed_by" text;--> statement-breakpoint
ALTER TABLE "event_note" ADD COLUMN IF NOT EXISTS "confirmed_at" timestamp with time zone;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_note_source" ADD CONSTRAINT "event_note_source_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_note_source" ADD CONSTRAINT "event_note_source_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_outcome" ADD CONSTRAINT "event_outcome_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_outcome" ADD CONSTRAINT "event_outcome_assignee_id_user_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_outcome" ADD CONSTRAINT "event_outcome_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_outcome" ADD CONSTRAINT "event_outcome_confirmed_by_user_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_outcome" ADD CONSTRAINT "event_outcome_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_note_source_event_id_created_at_idx" ON "event_note_source" USING btree ("event_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_note_source_delete_raw_after_idx" ON "event_note_source" USING btree ("delete_raw_after") WHERE "event_note_source"."storage_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_note_source_orphan_idx" ON "event_note_source" USING btree ("created_at") WHERE "event_note_source"."event_id" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_outcome_event_id_position_idx" ON "event_outcome" USING btree ("event_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "event_outcome_task_id_uidx" ON "event_outcome" USING btree ("task_id") WHERE "event_outcome"."task_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_outcome_confirmed_task_idx" ON "event_outcome" USING btree ("event_id") WHERE "event_outcome"."kind" = 'task' AND "event_outcome"."status" = 'confirmed';--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_note" ADD CONSTRAINT "event_note_confirmed_by_user_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "event_note" ADD CONSTRAINT "event_note_status_check" CHECK ("event_note"."status" in ('draft', 'waiting_confirm', 'confirmed'));
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;