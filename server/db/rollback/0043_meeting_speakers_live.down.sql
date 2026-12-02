-- Why: manual schema rollback of 0043_meeting_speakers_live (speaker separation + Rekam rapat); idempotent.
-- A live recording still `recording` cannot exist under the narrower CHECK, so it is marked failed first;
-- its chunk objects in storage are not deleted here (the chunk rows go with the table).
-- Speaker results and given speaker names are lost; the plain transcript stays.
-- Every statement tolerates a missing event_note_source, so it can run again after 0031's rollback.
-- After running this, remove the journal row so db:migrate can re-apply 0043:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796198459852;
DO $$ BEGIN
	UPDATE "event_note_source" SET "status" = 'failed', "error_code" = 'TRANSCRIBE_FAILED' WHERE "status" = 'recording';
EXCEPTION WHEN undefined_table THEN NULL; END $$;
DROP TABLE IF EXISTS "event_note_live_chunk";
ALTER TABLE IF EXISTS "event_note_source" DROP CONSTRAINT IF EXISTS "event_note_source_origin_check";
ALTER TABLE IF EXISTS "event_note_source" DROP CONSTRAINT IF EXISTS "event_note_source_speakers_status_check";
ALTER TABLE IF EXISTS "event_note_source" DROP CONSTRAINT IF EXISTS "event_note_source_status_check";
ALTER TABLE IF EXISTS "event_note_source" DROP COLUMN IF EXISTS "origin";
ALTER TABLE IF EXISTS "event_note_source" DROP COLUMN IF EXISTS "speakers_status";
ALTER TABLE IF EXISTS "event_note_source" DROP COLUMN IF EXISTS "speakers_error_code";
ALTER TABLE IF EXISTS "event_note_source" DROP COLUMN IF EXISTS "speakers_started_at";
ALTER TABLE IF EXISTS "event_note_source" DROP COLUMN IF EXISTS "utterances";
ALTER TABLE IF EXISTS "event_note_source" DROP COLUMN IF EXISTS "speaker_count";
ALTER TABLE IF EXISTS "event_note_source" DROP COLUMN IF EXISTS "speaker_names";
DO $$ BEGIN
	ALTER TABLE "event_note_source" ADD CONSTRAINT "event_note_source_status_check" CHECK ("event_note_source"."status" in ('pending', 'done', 'failed'));
EXCEPTION WHEN duplicate_object OR duplicate_table OR undefined_table THEN NULL; END $$;
