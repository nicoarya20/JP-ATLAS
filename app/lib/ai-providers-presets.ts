/** Provider presets of the AI settings form: what each one prefills (the owner can still edit every field). */
import type { AiAdapter, AiFeature, AiPreset } from '@server/ai/ai.features';

export type PresetDefaults = {
  label: string;
  adapter: AiAdapter;
  baseUrl: string;
  model: string;
  /** Local models usually run without a key. */
  keyOptional?: boolean;
};

// Anthropic and OpenRouter values mirror AI_PROVIDERS in server/ai/ai.config.ts (bare host, adapter adds the path).
export const PRESET_DEFAULTS: Record<AiPreset, PresetDefaults> = {
  anthropic: {
    label: 'Anthropic',
    adapter: 'anthropic_messages',
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-haiku-5-5',
  },
  openrouter: {
    label: 'OpenRouter',
    adapter: 'anthropic_messages',
    baseUrl: 'https://openrouter.ai/api',
    model: 'anthropic/claude-haiku-5.5',
  },
  openai: {
    label: 'OpenAI',
    adapter: 'openai_chat',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-5-mini',
  },
  gemini: {
    label: 'Google Gemini',
    adapter: 'openai_chat',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
  },
  deepseek: {
    label: 'DeepSeek',
    adapter: 'openai_chat',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  ollama: {
    label: 'Ollama (lokal)',
    adapter: 'openai_chat',
    baseUrl: 'http://localhost:11434/v1',
    model: 'llama3.1',
    keyOptional: true,
  },
  groq: {
    label: 'Groq',
    adapter: 'openai_chat',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'whisper-large-v3-turbo',
  },
  custom: { label: 'Kustom', adapter: 'openai_chat', baseUrl: '', model: '', keyOptional: true },
};

/** Presets a speech-to-text slot (`meeting_audio`) offers, with what each prefills. */
export const AUDIO_PRESET_DEFAULTS: Partial<Record<AiPreset, PresetDefaults>> = {
  groq: { ...PRESET_DEFAULTS.groq, adapter: 'openai_transcription' },
  openai: {
    ...PRESET_DEFAULTS.openai,
    adapter: 'openai_transcription',
    model: 'gpt-transcribe',
  },
  // A local whisper-server: key optional, base URL from the operator.
  custom: { ...PRESET_DEFAULTS.custom, adapter: 'openai_transcription' },
};

/** What `preset` prefills for `feature`: the transcription variants for `meeting_audio`, else the chat ones. */
export function presetDefaultsFor(preset: AiPreset, feature: AiFeature): PresetDefaults {
  return (
    (feature === 'meeting_audio' ? AUDIO_PRESET_DEFAULTS[preset] : undefined) ??
    PRESET_DEFAULTS[preset]
  );
}

/** Extra line under the preset picker; only the custom (gateway/proxy) preset has one. */
export const PRESET_HINT: Partial<Record<AiPreset, string>> = {
  custom: 'Untuk gateway/proxy kantor: isi base URL dan model dari pengelola gateway.',
};

/** Choices of the "Header otentikasi" select; `auto` stores null. */
export const AUTH_HEADER_OPTIONS = [
  { value: 'auto', label: 'Otomatis' },
  { value: 'x-api-key', label: 'x-api-key' },
  { value: 'bearer', label: 'Authorization: Bearer' },
] as const;

export const ADAPTER_LABEL: Record<AiAdapter, string> = {
  anthropic_messages: 'Anthropic Messages',
  openai_chat: 'OpenAI Chat Completions',
  openai_transcription: 'OpenAI Transcriptions (suara ke teks)',
};
