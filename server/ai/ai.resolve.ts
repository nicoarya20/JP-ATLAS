/**
 * Picks the AI settings one feature runs with: its own DB slot, else the `default` slot, else the
 * `SIMPLE_PM_AI*` env config, else nothing. The speech features (`meeting_audio`, `meeting_speakers`)
 * are the exception: a chat model cannot transcribe, so they never use the `default` slot or the chat
 * env; only their own slots, plus Groq from `GROQ_API_KEY` for an empty `meeting_audio` (there is no
 * env fallback for `meeting_speakers`). Slots are loaded and decrypted once and cached 60 s.
 *
 * Base URL safety (SSRF) is enforced when a slot is saved; the resolver does not re-resolve DNS.
 */
import { logger } from '../logger';
import { groqEnvConfig } from './ai.audio.config';
import {
  DEFAULT_AI_MAX_TOKENS,
  DEFAULT_AI_TIMEOUT_MS,
  DEFAULT_AUDIO_TIMEOUT_MS,
  envAiConfig,
  MAX_AI_MAX_TOKENS,
  MAX_AI_TIMEOUT_MS,
  MAX_AUDIO_TIMEOUT_MS,
} from './ai.config';
import { decryptKey, masterKeyReady } from './ai.crypto';
import {
  AI_FEATURES,
  type AiFeature,
  isDedicatedFeature,
  type ResolvableFeature,
} from './ai.features';
import { authHeaderFor, isKeylessAllowed } from './ai.key-policy';
import { listSlots } from './ai.slots.repo';
import type { ResolvedAi } from './ai.types';

export type ActiveSource = 'db' | 'default' | 'env' | 'none';
type SlotProblem = 'decrypt_failed' | 'disabled' | 'no_key';

type SlotRow = Awaited<ReturnType<typeof listSlots>>[number];
type Loaded = { row: SlotRow; apiKey: string | null; decryptFailed: boolean };
type Cache = { at: number; slots: Map<AiFeature, Loaded>; backups: Map<AiFeature, Loaded> };

const CACHE_TTL_MS = 60_000;
const CACHE_KEY = '__simplePmAiSlots';
const g = globalThis as unknown as Record<string, Cache | null | undefined>;

/** Drops the cached slots so the next call re-reads the database (after a save or an ops reset). */
export function invalidateAiSlots(): void {
  g[CACHE_KEY] = null;
}

/** Primary and backup slots with their keys decrypted, or null when the database cannot be read. */
async function loadSlots(): Promise<Cache | null> {
  const hit = g[CACHE_KEY];
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit;
  try {
    const slots = new Map<AiFeature, Loaded>();
    const backups = new Map<AiFeature, Loaded>();
    for (const row of await listSlots()) {
      const apiKey = await decryptKey(row);
      const loaded = { row, apiKey, decryptFailed: Boolean(row.keyCiphertext) && !apiKey };
      (row.role === 'primary' ? slots : backups).set(row.feature, loaded);
    }
    const cache = { at: Date.now(), slots, backups };
    g[CACHE_KEY] = cache;
    return cache;
  } catch (err) {
    logger.warn(
      { err: err instanceof Error ? err.message : String(err) },
      'ai provider slots could not be read; falling back to env',
    );
    return null;
  }
}

function problemOf({ row, apiKey, decryptFailed }: Loaded): SlotProblem | null {
  if (!row.enabled) return 'disabled';
  if (decryptFailed) return 'decrypt_failed';
  if (!apiKey && !isKeylessAllowed(row.preset, row.adapter)) return 'no_key';
  return null;
}

function toResolved(l: Loaded, source: 'db' | 'default'): ResolvedAi {
  const { row } = l;
  return {
    adapter: row.adapter,
    source,
    slotId: row.id,
    provider: row.preset === 'openrouter' ? 'openrouter' : 'anthropic',
    keyRecognized: true,
    auth: authHeaderFor(row),
    apiKey: l.apiKey ?? '',
    baseUrl: row.baseUrl.replace(/\/+$/, ''),
    model: row.model,
    timeoutMs:
      row.adapter === 'openai_transcription' || row.adapter === 'assemblyai_transcription'
        ? Math.min(row.timeoutMs ?? DEFAULT_AUDIO_TIMEOUT_MS, MAX_AUDIO_TIMEOUT_MS)
        : Math.min(row.timeoutMs ?? DEFAULT_AI_TIMEOUT_MS, MAX_AI_TIMEOUT_MS),
    maxTokens: Math.min(row.maxTokens ?? DEFAULT_AI_MAX_TOKENS, MAX_AI_MAX_TOKENS),
    systemInUser: row.systemInUser,
  };
}

/** The env fallback of a speech feature: Groq for `meeting_audio`, nothing for `meeting_speakers`. */
function speechEnvConfig(feature: AiFeature): ResolvedAi | null {
  return feature === 'meeting_audio' ? groqEnvConfig() : null;
}

/** The usable slots by feature, empty when the master key is not ready or the database is down. */
async function usableSlots(): Promise<Map<AiFeature, Loaded>> {
  return (await usableCache()).slots;
}

async function usableCache(): Promise<Cache> {
  const empty = { at: 0, slots: new Map(), backups: new Map() };
  if (!masterKeyReady()) return empty;
  return (await loadSlots()) ?? empty;
}

/** Usable settings for `feature` in failover order, each tagged with where it came from. */
export async function resolveCandidates(
  feature: ResolvableFeature,
): Promise<Array<{ cfg: ResolvedAi; slotRole: 'primary' | 'backup' | 'env' }>> {
  const { slots, backups } = await usableCache();
  const out: Array<{ cfg: ResolvedAi; slotRole: 'primary' | 'backup' | 'env' }> = [];
  const seen = new Set<string>();
  const add = (l: Loaded | undefined, source: 'db' | 'default', slotRole: 'primary' | 'backup') => {
    if (!l || problemOf(l) || seen.has(l.row.id)) return;
    seen.add(l.row.id);
    out.push({ cfg: toResolved(l, source), slotRole });
  };
  add(slots.get(feature), 'db', 'primary');
  if (isDedicatedFeature(feature)) {
    add(backups.get(feature), 'db', 'backup');
    const env = out.length === 0 ? speechEnvConfig(feature) : null;
    if (env) out.push({ cfg: env, slotRole: 'env' });
    return out;
  }
  const dflt = slots.get('default');
  if (dflt && !problemOf(dflt)) add(dflt, 'default', 'primary');
  else {
    const env = envAiConfig();
    if (env) out.push({ cfg: env, slotRole: 'env' });
  }
  add(backups.get(feature), 'db', 'backup');
  add(backups.get('default'), 'default', 'backup');
  return out;
}

/** The settings `feature` runs with, or null when nothing is configured. */
export async function resolveAi(feature: ResolvableFeature): Promise<ResolvedAi | null> {
  const slots = await usableSlots();
  const own = slots.get(feature);
  if (own && !problemOf(own)) return toResolved(own, 'db');
  if (isDedicatedFeature(feature)) return speechEnvConfig(feature);
  const dflt = slots.get('default');
  if (dflt && !problemOf(dflt)) return toResolved(dflt, 'default');
  return envAiConfig();
}

/** True when `resolveAi(feature)` would find settings. */
export async function aiAvailable(feature: ResolvableFeature): Promise<boolean> {
  return (await resolveAi(feature)) !== null;
}

/** True when a speech-to-text provider is set up (a usable `meeting_audio` slot or `GROQ_API_KEY`); hides the upload button otherwise. */
export async function isMeetingAudioAvailable(): Promise<boolean> {
  return (await resolveCandidates('meeting_audio')).length > 0;
}

/** Where each feature gets its settings from, for the super-admin settings page; never includes a key. */
export async function describeSources(): Promise<{
  masterKeyReady: boolean;
  env: {
    configured: boolean;
    provider: string | null;
    model: string | null;
    keyLast4: string | null;
  };
  features: Array<{
    feature: AiFeature;
    active: ActiveSource;
    usable: boolean;
    problem: SlotProblem | null;
  }>;
}> {
  const ready = masterKeyReady();
  const slots = await usableSlots();
  const env = envAiConfig();
  const dflt = slots.get('default');
  const dfltOk = dflt ? !problemOf(dflt) : false;
  const fallback: ActiveSource = env ? 'env' : 'none';

  const features = AI_FEATURES.map((feature) => {
    const own = slots.get(feature);
    const problem = own ? problemOf(own) : null;
    let active: ActiveSource;
    if (own && !problem) active = 'db';
    else if (isDedicatedFeature(feature)) active = speechEnvConfig(feature) ? 'env' : 'none';
    else if (feature !== 'default' && dfltOk) active = 'default';
    else active = fallback;
    return { feature, active, usable: active !== 'none', problem };
  });

  return {
    masterKeyReady: ready,
    env: {
      configured: env !== null,
      provider: env?.provider ?? null,
      model: env?.model ?? null,
      keyLast4: env ? env.apiKey.slice(-4) : null,
    },
    features,
  };
}
