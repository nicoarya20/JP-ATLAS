-- Why: A failed recording keeps its reason in the row so it survives a restart instead of an in-memory map
ALTER TABLE "event_note_source" ADD COLUMN IF NOT EXISTS "error_code" text;