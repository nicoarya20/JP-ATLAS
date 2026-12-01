/**
 * Settings of the `meeting_audio` feature that do not come from a database slot: the Groq fallback
 * read from `GROQ_API_KEY` at call time (like `envAiConfig`, not part of `server/env.ts`), the
 * language and the spoken-name hint.
 */
import { DEFAULT_AUDIO_TIMEOUT_MS } from './ai.config';
import type { ResolvedAi } from './ai.types';

export const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
export const GROQ_AUDIO_MODEL = 'whisper-large-v3-turbo';
export const OPENAI_AUDIO_MODEL = 'gpt-transcribe';

/** The Groq settings for an empty `meeting_audio` slot, or null when `GROQ_API_KEY` is not set. */
export function groqEnvConfig(
  env: Record<string, string | undefined> = process.env,
): ResolvedAi | null {
  const apiKey = env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    adapter: 'openai_transcription',
    source: 'env',
    slotId: null,
    provider: 'anthropic',
    keyRecognized: true,
    auth: 'bearer',
    apiKey,
    baseUrl: GROQ_BASE_URL,
    model: GROQ_AUDIO_MODEL,
    timeoutMs: DEFAULT_AUDIO_TIMEOUT_MS,
    maxTokens: 1,
  };
}
