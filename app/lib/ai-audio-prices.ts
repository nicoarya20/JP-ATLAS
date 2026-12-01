/**
 * Published speech-to-text prices (USD per audio minute, verified 1 Dec 2026) that the price form
 * prefills. Mirrors AUDIO_PRICE_DEFAULTS in server/ai/ai.pricing.ts, which the client cannot import
 * (it pulls in the database); tests/ai-audio-prices.test.ts keeps both in sync.
 */
export const AUDIO_PRICE_PREFILL: Readonly<Record<string, number>> = {
  'whisper-large-v3-turbo': 0.000667, // Groq
  'gpt-transcribe': 0.0045, // OpenAI
};

/** The prefill for `model` (case-insensitive, trimmed), or null when none is published. */
export function audioPriceFor(model: string): number | null {
  return AUDIO_PRICE_PREFILL[model.trim().toLowerCase()] ?? null;
}
