/** Exact per-user daily admission of assistant turns, backed by `ai_turn` rows. */
import { and, count, eq, gte, lt, sql } from 'drizzle-orm';
import { assistantDailyLimit } from '../ai/ai.policy.repo';
import { AiQuotaError, quotaDayWindow } from '../ai/ai.quota';
import { db } from '../db';
import { aiTurn } from '../db/schema.ai-usage';

/** Feature name stored on assistant turns. */
const TURN_FEATURE = 'assistant';

/** How an admitted turn ended; `aborted` is stored as `error` because `ai_turn` has no aborted state. */
export type TurnOutcome = 'ok' | 'error' | 'aborted';

/** Today's assistant usage of a user against the role's daily message limit. */
export type AssistantUsage = { limit: number; used: number; resetAt: Date };

async function turnsToday(
  tx: Pick<typeof db, 'select'>,
  userId: string,
  window: { start: Date; resetAt: Date },
): Promise<number> {
  const [row] = await tx
    .select({ n: count() })
    .from(aiTurn)
    .where(
      and(
        eq(aiTurn.userId, userId),
        eq(aiTurn.feature, TURN_FEATURE),
        gte(aiTurn.createdAt, window.start),
        lt(aiTurn.createdAt, window.resetAt),
      ),
    );
  return row?.n ?? 0;
}

/**
 * Admits one assistant turn: serializes per user with an advisory lock, counts today's turns and
 * inserts an `admitted` row. Throws `AiQuotaError` when the role's daily limit is reached.
 */
export async function admitTurn(
  userId: string,
  role: string,
  conversationId: string | null = null,
): Promise<{ turnId: string; limit: number; used: number; resetAt: Date }> {
  const [limit, window] = await Promise.all([assistantDailyLimit(role), quotaDayWindow()]);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
    const used = await turnsToday(tx, userId, window);
    if (used >= limit) throw new AiQuotaError(window.resetAt);
    const [row] = await tx
      .insert(aiTurn)
      .values({ userId, feature: TURN_FEATURE, conversationId, status: 'admitted' })
      .returning({ id: aiTurn.id });
    return { turnId: (row as { id: string }).id, limit, used: used + 1, resetAt: window.resetAt };
  });
}

/** Records how an admitted turn ended (`aborted` is stored as `error`). */
export async function finishTurn(turnId: string, outcome: TurnOutcome): Promise<void> {
  await db
    .update(aiTurn)
    .set({ status: outcome === 'ok' ? 'ok' : 'error' })
    .where(eq(aiTurn.id, turnId));
}

/** Links an admitted turn to the conversation it created or continued. */
export async function attachTurnConversation(
  turnId: string,
  conversationId: string,
): Promise<void> {
  await db.update(aiTurn).set({ conversationId }).where(eq(aiTurn.id, turnId));
}

/** Today's used count, limit and reset time for GET /status (turns count even when they failed). */
export async function assistantUsage(userId: string, role: string): Promise<AssistantUsage> {
  const [limit, window] = await Promise.all([assistantDailyLimit(role), quotaDayWindow()]);
  const used = await turnsToday(db, userId, window);
  return { limit, used, resetAt: window.resetAt };
}
