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
};

/** Features a call can resolve settings for; `default` is only a fallback slot, never a caller. */
export type ResolvableFeature = Exclude<AiFeature, 'default'>;

/** Wire protocols a slot can speak. */
export const AI_ADAPTERS = ['anthropic_messages', 'openai_chat', 'openai_transcription'] as const;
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
  'custom',
] as const;
export type AiPreset = (typeof AI_PRESETS)[number];

/** Slot roles; phase A writes only `primary`, `backup` is reserved for failover. */
export const AI_SLOT_ROLES = ['primary', 'backup'] as const;
export type AiSlotRole = (typeof AI_SLOT_ROLES)[number];
