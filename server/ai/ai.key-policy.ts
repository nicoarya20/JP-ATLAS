/** Rules for when a provider slot may run without a key and when its stored key may be reused. */

export const KEY_REQUIRED_MESSAGE = 'Base URL berubah — masukkan ulang key untuk alamat baru.';

/** Ollama and custom OpenAI-compatible endpoints (chat or a local whisper-server) may run without a key. */
export function isKeylessAllowed(preset: string, adapter: string): boolean {
  return (
    preset === 'ollama' ||
    (preset === 'custom' && (adapter === 'openai_chat' || adapter === 'openai_transcription'))
  );
}

/** The header choices a slot may store; null in the DB means automatic. */
export const AI_AUTH_HEADERS = ['x-api-key', 'bearer'] as const;
export type AiAuthChoice = (typeof AI_AUTH_HEADERS)[number];

/**
 * The header the key goes in: the slot's own choice, else automatic. Automatic keeps the
 * pre-0034 behaviour: Anthropic Messages -> x-api-key (OpenRouter excepted: it wants bearer),
 * OpenAI Chat -> bearer. Company gateways differ, hence the explicit choice.
 */
export function authHeaderFor(slot: {
  adapter: string;
  preset: string;
  authHeader?: string | null;
}): AiAuthChoice {
  if (slot.authHeader === 'x-api-key' || slot.authHeader === 'bearer') return slot.authHeader;
  return slot.adapter === 'anthropic_messages' && slot.preset !== 'openrouter'
    ? 'x-api-key'
    : 'bearer';
}

function originOf(url: string): string | null {
  try {
    return new URL(url.trim()).origin;
  } catch {
    return null;
  }
}

/** True when both URLs share scheme, host and port, so a stored key may be sent to the new one. */
export function sameOrigin(a: string, b: string): boolean {
  const oa = originOf(a);
  return oa !== null && oa === originOf(b);
}
