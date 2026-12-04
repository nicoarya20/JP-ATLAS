-- Why: manual schema rollback of 0046_ai_message_links (links stored on assistant messages); idempotent.
-- Only the saved links are lost; the answer texts stay, and reloaded conversations show them without links again.
-- After running this, remove the journal row so db:migrate can re-apply 0046:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796356324876;
ALTER TABLE "ai_message" DROP COLUMN IF EXISTS "links";
