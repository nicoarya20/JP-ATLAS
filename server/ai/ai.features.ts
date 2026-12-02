/** The AI features that can have their own provider slot, plus the adapters and presets a slot may use. */

/** Features with a provider slot; `default` is the fallback every other feature uses when it has none. */
export const AI_FEATURES = [
  'default',
  'task_draft',
  'project_draft',
  'meeting_photo',
  'meeting_outcomes',
  'meeting_audio',
  'assistant',
  'meeting_speakers',
] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

/** Indonesian display name of each feature. */
export const AI_FEATURE_LABEL: Record<AiFeature, string> = {
  default: 'Default',
  task_draft: 'Draf tugas',
  project_draft: 'Draf proyek',
  meeting_photo: 'Foto rapat',
  meeting_outcomes: 'Hasil rapat',
  meeting_audio: 'Suara rapat',
  assistant: 'Asisten',
  meeting_speakers: 'Pemisah pembicara',
};

/** Features a call can resolve settings for; `default` is only a fallback slot, never a caller. */
export type ResolvableFeature = Exclude<AiFeature, 'default'>;

/** Wire protocols a slot can speak. */
export const AI_ADAPTERS = [
  'anthropic_messages',
  'openai_chat',
  'openai_transcription',
  'assemblyai_transcription',
] as const;
export type AiAdapter = (typeof AI_ADAPTERS)[number];

/** Provider presets offered in the settings form; `custom` is a free base URL. */
export const AI_PRESETS = [
  'anthropic',
  'openrouter',
  'openai',
  'gemini',
  'deepseek',
  'ollama',
  'groq',
  'assemblyai',
  'custom',
] as const;
export type AiPreset = (typeof AI_PRESETS)[number];

/**
 * Features bound to one adapter each way: the feature accepts only that adapter, and the adapter
 * serves only that feature. Neither uses the `default` slot or the chat env.
 */
export const DEDICATED_ADAPTER = {
  meeting_audio: 'openai_transcription',
  meeting_speakers: 'assemblyai_transcription',
} as const satisfies Partial<Record<AiFeature, AiAdapter>>;
export type DedicatedFeature = keyof typeof DEDICATED_ADAPTER;

/** True when `feature` only runs on its own dedicated adapter (speech features). */
export function isDedicatedFeature(feature: AiFeature): feature is DedicatedFeature {
  return Object.hasOwn(DEDICATED_ADAPTER, feature);
}

/** Slot roles; phase A writes only `primary`, `backup` is reserved for failover. */
export const AI_SLOT_ROLES = ['primary', 'backup'] as const;
export type AiSlotRole = (typeof AI_SLOT_ROLES)[number];
