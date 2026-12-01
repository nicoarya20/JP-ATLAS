/** Scoped cleanup of `ai_usage_event` / `ai_failover_event` rows that AI tests create as a side effect. */
import { and, eq, gte, inArray, isNull, or } from 'drizzle-orm';
import { db } from '../../server/db';
import { aiProviderSlot } from '../../server/db/schema';
import { aiFailoverEvent, aiUsageEvent } from '../../server/db/schema.ai-usage';

/** Deletes ledger rows that point at the slots of `features`; call before those slots are deleted (the FK nulls on delete). */
export async function purgeLedgerForFeatureSlots(features: readonly string[]) {
  const slots = await db
    .select({ id: aiProviderSlot.id })
    .from(aiProviderSlot)
    .where(inArray(aiProviderSlot.feature, features as never[]));
  const ids = slots.map((s) => s.id);
  if (ids.length === 0) return;
  await db.delete(aiUsageEvent).where(inArray(aiUsageEvent.slotId, ids));
  await db
    .delete(aiFailoverEvent)
    .where(or(inArray(aiFailoverEvent.fromSlotId, ids), inArray(aiFailoverEvent.toSlotId, ids)));
}

/** Deletes slot-less, user-less, turn-less failover rows written since `since` (fire-and-forget writes, so it waits briefly). */
export async function purgeOrphanFailoverSince(since: Date) {
  await Bun.sleep(40);
  await db
    .delete(aiFailoverEvent)
    .where(
      and(
        gte(aiFailoverEvent.createdAt, since),
        isNull(aiFailoverEvent.fromSlotId),
        isNull(aiFailoverEvent.toSlotId),
        isNull(aiFailoverEvent.turnId),
      ),
    );
}

/** Deletes usage rows written on behalf of `userId`; call before the user is deleted (the FK nulls on delete). */
export async function purgeUsageForUser(userId: string) {
  await Bun.sleep(40);
  await db.delete(aiUsageEvent).where(eq(aiUsageEvent.userId, userId));
}

/** Deletes env-key (slot-less, user-less) ledger rows of `features` written since `since`; waits for fire-and-forget writes. */
export async function purgeEnvLedgerSince(since: Date, features: readonly string[]) {
  await Bun.sleep(150);
  const f = features as never[];
  await db
    .delete(aiUsageEvent)
    .where(
      and(
        gte(aiUsageEvent.createdAt, since),
        inArray(aiUsageEvent.feature, f),
        eq(aiUsageEvent.slotRole, 'env'),
        isNull(aiUsageEvent.slotId),
        isNull(aiUsageEvent.userId),
        isNull(aiUsageEvent.turnId),
      ),
    );
  await db
    .delete(aiFailoverEvent)
    .where(
      and(
        gte(aiFailoverEvent.createdAt, since),
        inArray(aiFailoverEvent.feature, f),
        isNull(aiFailoverEvent.fromSlotId),
        isNull(aiFailoverEvent.toSlotId),
        isNull(aiFailoverEvent.turnId),
      ),
    );
}
