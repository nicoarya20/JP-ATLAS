/** Provider presets of the AI settings form: what each one prefills (the owner can still edit every field). */
import { AI_PRESETS, type AiAdapter, type AiFeature, type AiPreset } from '@server/ai/ai.features';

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
  // Speaker separation only (`meeting_speakers`); the model goes into `speech_models`.
  assemblyai: {
    label: 'AssemblyAI',
    adapter: 'assemblyai_transcription',
    baseUrl: 'https://api.assemblyai.com',
    model: 'assemblyai-stt-3-7',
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

/** Provider choices of a speech-to-text slot, Groq first (the default). */
export const AUDIO_PRESETS: AiPreset[] = ['groq', 'openai', 'custom'];

/** Provider choices of the speaker-separation slot (`meeting_speakers`). */
export const SPEAKER_PRESETS: AiPreset[] = ['assemblyai'];

/** Presets that only a speech feature may offer; chat slots never list them. */
const SPEECH_ONLY_PRESETS: ReadonlySet<AiPreset> = new Set(SPEAKER_PRESETS);

/** Longest timeout (ms) a speech-to-text slot accepts; other slots stop at 60 s. */
export const AUDIO_TIMEOUT_MAX_MS = 300_000;
export const CHAT_TIMEOUT_MAX_MS = 60_000;

/** Hint under the provider picker of a speech-to-text slot. */
export const AUDIO_PRESET_HINT: Partial<Record<AiPreset, string>> = {
  custom:
    'Server whisper lokal, key opsional. Contoh: http://localhost:8080/v1 untuk whisper-server --inference-path /v1/audio/transcriptions',
};

/** Presets the picker offers for `feature`. */
export function presetsFor(feature: AiFeature): AiPreset[] {
  if (feature === 'meeting_audio') return AUDIO_PRESETS;
  if (feature === 'meeting_speakers') return SPEAKER_PRESETS;
  return AI_PRESETS.filter((p) => !SPEECH_ONLY_PRESETS.has(p));
}

/** First preset a new slot of `feature` starts with. */
export function defaultPresetFor(feature: AiFeature): AiPreset {
  if (feature === 'meeting_audio') return 'groq';
  return feature === 'meeting_speakers' ? 'assemblyai' : 'anthropic';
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
  assemblyai_transcription: 'AssemblyAI (pemisah pembicara)',
};
