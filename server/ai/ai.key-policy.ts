/** Rules for when a provider slot may run without a key and when its stored key may be reused. */

export const KEY_REQUIRED_MESSAGE = 'Base URL berubah — masukkan ulang key untuk alamat baru.';

/** Ollama and custom OpenAI-compatible endpoints may run without a key. */
export function isKeylessAllowed(preset: string, adapter: string): boolean {
  return preset === 'ollama' || (adapter === 'openai_chat' && preset === 'custom');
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
