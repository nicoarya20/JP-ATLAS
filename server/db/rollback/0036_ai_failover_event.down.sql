-- Why: manual schema rollback of 0036_ai_failover_event (AI Phase C); idempotent.
-- Drops the failover event history. Failover itself is code; without this table it cannot be recorded.
-- Roll back 0037 first. After running this, remove the journal row so db:migrate can re-apply 0036:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796096261887;
DROP TABLE IF EXISTS "ai_failover_event";
