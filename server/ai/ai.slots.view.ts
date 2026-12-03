/** The shape of a provider slot the settings API returns: everything but the ciphertext and IV. */
import type { AiProviderSlot } from '../db/schema';

export type SlotView = {
  id: string;
  feature: AiProviderSlot['feature'];
  adapter: AiProviderSlot['adapter'];
  preset: AiProviderSlot['preset'];
  baseUrl: string;
  model: string;
  hasKey: boolean;
  keyLast4: string | null;
  authHeader: AiProviderSlot['authHeader'];
  systemInUser: boolean;
  timeoutMs: number | null;
  maxTokens: number | null;
  enabled: boolean;
  lastTestedAt: string | null;
  lastTestOk: boolean | null;
  lastTestReason: string | null;
  updatedAt: string;
};

/** Strips the encrypted key; callers learn only that a key exists and its last four characters. */
export function toSlotView(row: AiProviderSlot): SlotView {
  return {
    id: row.id,
    feature: row.feature,
    adapter: row.adapter,
    preset: row.preset,
    baseUrl: row.baseUrl,
    model: row.model,
    hasKey: Boolean(row.keyCiphertext),
    keyLast4: row.keyLast4,
    authHeader: row.authHeader,
    systemInUser: row.systemInUser,
    timeoutMs: row.timeoutMs,
    maxTokens: row.maxTokens,
    enabled: row.enabled,
    lastTestedAt: row.lastTestedAt?.toISOString() ?? null,
    lastTestOk: row.lastTestOk,
    lastTestReason: row.lastTestReason,
    updatedAt: row.updatedAt.toISOString(),
  };
}
