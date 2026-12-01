-- Why: manual schema rollback of 0035_ai_usage_ledger (AI Phase B); idempotent.
-- Drops the AI usage ledger, model prices, the AI policy row and assistant turns. Usage history,
-- entered prices and any daily limits are lost; AI calls keep working without quotas.
-- Roll back 0037 and 0036 first. After running this, remove the journal row so db:migrate can re-apply 0035:
--   DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796096239484;
DROP TABLE IF EXISTS "ai_usage_event";
DROP TABLE IF EXISTS "ai_turn";
DROP TABLE IF EXISTS "ai_policy";
DROP TABLE IF EXISTS "ai_model_price";
