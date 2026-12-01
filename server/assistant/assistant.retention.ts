/** Assistant retention: deletes conversations idle past `ai_policy.assistant_retention_days`. */
import { sql } from 'drizzle-orm';
import { getAiPolicy } from '../ai/ai.policy.repo';
import { db } from '../db';
import { aiConversation } from '../db/schema.ai-assistant';
import { logger } from '../logger';

const DAY_MS = 86_400_000;

/**
 * Deletes conversations whose last message is older than the policy window; messages cascade.
 * `ai_turn` has no FK to conversations, so the quota trail is never touched. Returns the count.
 */
export async function purgeExpiredConversations(now = new Date()): Promise<number> {
  const { assistantRetentionDays } = await getAiPolicy();
  const cutoff = new Date(now.getTime() - assistantRetentionDays * DAY_MS).toISOString();
  const deleted = await db
    .delete(aiConversation)
    .where(sql`${aiConversation.lastMessageAt} < ${cutoff}::timestamptz`)
    .returning({ id: aiConversation.id });
  if (deleted.length > 0) {
    logger.info(
      { deleted: deleted.length, retentionDays: assistantRetentionDays },
      'assistant conversations purged',
    );
  }
  return deleted.length;
}
