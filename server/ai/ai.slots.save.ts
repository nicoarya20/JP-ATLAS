/** Saving and deleting one provider slot (primary or backup): validation, persistence, cache and breaker reset. */

import type { AiProviderSlot } from '../db/schema';
import { allowPrivateUrls, checkBaseUrl } from './ai.base-url';
import { clearBreaker } from './ai.breaker';
import { MAX_AI_TIMEOUT_MS } from './ai.config';
import { masterKeyReady } from './ai.crypto';
import {
  AI_FEATURE_LABEL,
  type AiAdapter,
  type AiFeature,
  type AiPreset,
  type AiSlotRole,
  DEDICATED_ADAPTER,
  type DedicatedFeature,
  isDedicatedFeature,
} from './ai.features';
import { isKeylessAllowed, KEY_REQUIRED_MESSAGE, sameOrigin } from './ai.key-policy';
import { invalidateAiSlots } from './ai.resolve';
import { deleteSlot, getSlot, upsertSlot } from './ai.slots.repo';

export type SaveSlotBody = {
  preset: AiPreset;
  adapter: AiAdapter;
  baseUrl: string;
  model: string;
  authHeader?: 'x-api-key' | 'bearer' | null;
  /** Compatibility mode: send the system prompt inside the first user message. */
  systemInUser?: boolean;
  apiKey?: string;
  clearKey?: boolean;
  timeoutMs?: number | null;
  maxTokens?: number | null;
  enabled: boolean;
};

export type SaveSlotResult =
  | { ok: true; row: AiProviderSlot; keyChanged: boolean; baseUrl: string }
  | { ok: false; httpStatus: 400 | 422 | 503; error: string; code: string };

/** Indonesian name of each dedicated adapter, as the settings form shows it. */
const DEDICATED_ADAPTER_LABEL: Record<DedicatedFeature, string> = {
  meeting_audio: 'OpenAI Transcriptions (suara ke teks)',
  meeting_speakers: 'AssemblyAI (pemisah pembicara)',
};

/** The Indonesian reason this feature/adapter/timeout pairing is refused, or null when it is allowed. */
export function slotRuleError(
  feature: AiFeature,
  adapter: AiAdapter,
  timeoutMs?: number | null,
): string | null {
  if (isDedicatedFeature(feature) && adapter !== DEDICATED_ADAPTER[feature]) {
    return `Slot ${AI_FEATURE_LABEL[feature]} hanya bisa memakai adapter ${DEDICATED_ADAPTER_LABEL[feature]}.`;
  }
  const owner = (Object.keys(DEDICATED_ADAPTER) as DedicatedFeature[]).find(
    (f) => DEDICATED_ADAPTER[f] === adapter,
  );
  if (owner && owner !== feature) {
    const name = DEDICATED_ADAPTER_LABEL[owner].replace(/ \(.*\)$/, '');
    return `Adapter ${name} hanya bisa dipakai oleh fitur ${AI_FEATURE_LABEL[owner]}.`;
  }
  if (!owner && timeoutMs != null && timeoutMs > MAX_AI_TIMEOUT_MS) {
    return `Batas waktu maksimal ${MAX_AI_TIMEOUT_MS / 1000} detik; lebih lama hanya untuk fitur suara.`;
  }
  return null;
}

/**
 * The Indonesian reason this preset/adapter pairing is refused, or null when it is allowed: the
 * `assemblyai` preset and the `assemblyai_transcription` adapter only go together.
 */
export function presetRuleError(preset: AiPreset, adapter: AiAdapter): string | null {
  const presetIsAai = preset === 'assemblyai';
  if (presetIsAai === (adapter === 'assemblyai_transcription')) return null;
  return presetIsAai
    ? 'Penyedia AssemblyAI hanya bisa memakai adapter AssemblyAI (pemisah pembicara).'
    : 'Adapter AssemblyAI hanya bisa dipakai dengan penyedia AssemblyAI.';
}

/** Validates and stores the (feature, role) slot, then drops the slot cache and the breaker state. */
export async function saveSlot(
  feature: AiFeature,
  role: AiSlotRole,
  body: SaveSlotBody,
  actorId: string,
): Promise<SaveSlotResult> {
  const rule =
    slotRuleError(feature, body.adapter, body.timeoutMs) ??
    presetRuleError(body.preset, body.adapter);
  if (rule) return { ok: false, httpStatus: 400, error: rule, code: 'AI_ADAPTER_NOT_ALLOWED' };
  if (!masterKeyReady()) {
    return {
      ok: false,
      httpStatus: 503,
      error:
        'Kunci utama enkripsi (SIMPLE_PM_AI_MASTER_KEY) belum diatur, jadi key belum bisa disimpan.',
      code: 'AI_MASTER_KEY_MISSING',
    };
  }
  const baseUrl = body.baseUrl.trim();
  const check = await checkBaseUrl(baseUrl, { allowPrivate: allowPrivateUrls() });
  if (!check.ok) return { ok: false, httpStatus: 422, error: check.reason, code: check.code };

  const newKey = body.apiKey?.trim() || undefined;
  // The stored key is kept only for the same origin; a new host needs a new key (or none, if keyless).
  let clearKey = body.clearKey;
  const saved = await getSlot(feature, role);
  if (saved && !newKey && !sameOrigin(saved.baseUrl, baseUrl)) {
    if (isKeylessAllowed(body.preset, body.adapter)) clearKey = true;
    else if (!clearKey) {
      return { ok: false, httpStatus: 422, error: KEY_REQUIRED_MESSAGE, code: 'AI_KEY_REQUIRED' };
    }
  }
  const row = await upsertSlot(
    {
      feature,
      role,
      adapter: body.adapter,
      preset: body.preset,
      baseUrl,
      model: body.model.trim(),
      apiKey: newKey,
      clearKey,
      authHeader: body.authHeader ?? null,
      // Like authHeader, a PUT without the field resets it (here to false): the form always sends it.
      systemInUser: body.systemInUser ?? false,
      timeoutMs: body.timeoutMs ?? null,
      maxTokens: body.maxTokens ?? null,
      enabled: body.enabled,
    },
    actorId,
  );
  invalidateAiSlots();
  clearBreaker(row.id);
  return { ok: true, row, keyChanged: Boolean(newKey) || Boolean(clearKey), baseUrl };
}

/** Deletes the (feature, role) slot; returns the removed row, or null when there was none. */
export async function removeSlot(
  feature: AiFeature,
  role: AiSlotRole,
): Promise<AiProviderSlot | null> {
  const existing = await getSlot(feature, role);
  if (!existing || !(await deleteSlot(feature, role))) return null;
  invalidateAiSlots();
  clearBreaker(existing.id);
  return existing;
}
