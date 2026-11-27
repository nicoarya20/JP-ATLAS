-- Why: manual schema rollback of 0028_project_member_role (R14 §3.2, L3); idempotent.
-- Drops only an index; no data is lost. The manager lookups keep working without it (they fall back to
-- the project_member primary key and read every member row of the project).
-- After running this, remove the journal row so db:migrate can re-apply 0028:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1795764406392;
DROP INDEX IF EXISTS "project_member_project_id_role_idx";
