/**
 * Persistence of AI provider slots. Rows come back as stored (ciphertext, never plaintext); callers
 * that need the key call `decryptKey` themselves.
 */
import { and, asc, eq } from 'drizzle-orm';
import { db } from '../db';
import { type AiProviderSlot, aiProviderSlot } from '../db/schema';
import { encryptKey, last4 } from './ai.crypto';
import type { AiAdapter, AiFeature, AiPreset, AiSlotRole } from './ai.features';

export type SlotInput = {
  feature: AiFeature;
  role?: AiSlotRole;
  adapter: AiAdapter;
  preset: AiPreset;
  baseUrl: string;
  model: string;
  /** A new plain key to encrypt; omit to keep the stored key. */
  apiKey?: string;
  /** Remove the stored key (ignored when `apiKey` is given). */
  clearKey?: boolean;
  /** Header the key is sent in; null/omitted = automatic. */
  authHeader?: 'x-api-key' | 'bearer' | null;
  /** Compatibility mode (migration 0045); omitted = off. */
  systemInUser?: boolean;
  timeoutMs?: number | null;
  maxTokens?: number | null;
  enabled?: boolean;
};

/** All slots, ordered by feature then role. */
export async function listSlots(): Promise<AiProviderSlot[]> {
  return db
    .select()
    .from(aiProviderSlot)
    .orderBy(asc(aiProviderSlot.feature), asc(aiProviderSlot.role));
}

/** One slot, or null when the feature has none. */
export async function getSlot(
  feature: AiFeature,
  role: AiSlotRole = 'primary',
): Promise<AiProviderSlot | null> {
  const [row] = await db
    .select()
    .from(aiProviderSlot)
    .where(and(eq(aiProviderSlot.feature, feature), eq(aiProviderSlot.role, role)))
    .limit(1);
  return row ?? null;
}

/** Creates or updates the (feature, role) slot, encrypting a new key and keeping the old one otherwise. */
export async function upsertSlot(input: SlotInput, actorId: string): Promise<AiProviderSlot> {
  const role = input.role ?? 'primary';
  const existing = await getSlot(input.feature, role);
  const id = existing?.id ?? crypto.randomUUID();

  let keyFields: Partial<AiProviderSlot> = {};
  if (input.apiKey) {
    const enc = await encryptKey(id, input.apiKey);
    keyFields = {
      keyCiphertext: enc.ciphertext,
      keyIv: enc.iv,
      keyVersion: enc.version,
      keyLast4: last4(input.apiKey),
    };
  } else if (input.clearKey) {
    keyFields = { keyCiphertext: null, keyIv: null, keyLast4: null };
  }

  const fields = {
    adapter: input.adapter,
    preset: input.preset,
    baseUrl: input.baseUrl,
    model: input.model,
    authHeader: input.authHeader ?? null,
    systemInUser: input.systemInUser ?? false,
    timeoutMs: input.timeoutMs ?? null,
    maxTokens: input.maxTokens ?? null,
    enabled: input.enabled ?? true,
    updatedBy: actorId,
    ...keyFields,
  };

  try {
    if (existing) {
      const [row] = await db
        .update(aiProviderSlot)
        .set(fields)
        .where(eq(aiProviderSlot.id, id))
        .returning();
      if (row) return row;
    } else {
      const [row] = await db
        .insert(aiProviderSlot)
        .values({ id, feature: input.feature, role, ...fields })
        .returning();
      if (row) return row;
    }
  } catch (err) {
    throw new Error(
      `Gagal menyimpan slot AI ${input.feature}/${role}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  throw new Error(`Gagal menyimpan slot AI ${input.feature}/${role}: baris tidak ditemukan`);
}

/** Deletes a slot; true when a row was removed. */
export async function deleteSlot(
  feature: AiFeature,
  role: AiSlotRole = 'primary',
): Promise<boolean> {
  const rows = await db
    .delete(aiProviderSlot)
    .where(and(eq(aiProviderSlot.feature, feature), eq(aiProviderSlot.role, role)))
    .returning({ id: aiProviderSlot.id });
  return rows.length > 0;
}

/** Stores the outcome of a connection test on the slot. */
export async function recordTest(
  slotId: string,
  result: { ok: boolean; reason?: string | null },
): Promise<void> {
  await db
    .update(aiProviderSlot)
    .set({
      lastTestedAt: new Date(),
      lastTestOk: result.ok,
      lastTestReason: result.reason ?? null,
    })
    .where(eq(aiProviderSlot.id, slotId));
}
